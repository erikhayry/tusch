import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { generatePanelImage, storedComic } from '../../../../../../tests/e2e/createdComic';
import { focusedAlertDialog, focusedDialog } from '../../../../../../tests/e2e/confirm';
import { EXAMPLE_KEPT, seedComics } from '../../../../../../tests/e2e/examples';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { gotoPanel, referenceOption } from '../../[panel]/test/utils/characterReferences';
import { characterSection, characterTile, cropDialog } from '../utils/comicPage';

const firstCharacter = (comic: Comic) => {
	const [character] = comic.characters;
	if (!character) {
		throw new Error(`comic ${comic.id} has no characters`);
	}
	return character;
};

const thumbnail = (comic: Comic, name: string, number: number) =>
	m.characterHeadAlt({ name, number, title: comic.panels[number - 1]?.editorialTitle ?? '' });

Given('its first two panels have an image', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	for (const panel of comic.panels.slice(0, 2)) {
		await generatePanelImage(page, comic.id, panel.id);
	}
	ctx.comic = await storedComic(page, comic.id);
});

// An example stored by an earlier visit: its panel images place the characters, but the
// crops were never stored (only a panel image made in the app stores them, REQ-014).
Given(
	'my browser stores an example comic from an earlier visit whose crops were never made',
	async ({ page, ctx }) => {
		await seedComics(page, [EXAMPLE_KEPT]);
		ctx.comic = EXAMPLE_KEPT;
	},
);

/**
 * Open the crop dialog from the first character's thumbnail for panel 1, and wait for it to
 * take focus: a Tab sent before that moves focus outside it, and the next step's walk to a
 * button in it can run out of time under load (#536, #531; the same race as #447).
 */
async function openCrop(page: Page, comic: Comic) {
	await activate(
		page,
		page.getByLabel(thumbnail(comic, firstCharacter(comic).name, 1), { exact: true }),
	);
	return focusedDialog(page, ['dialog']);
}

async function openComicPage(page: Page, comic: Comic) {
	await page.setViewportSize({ width: 1280, height: 900 });
	await gotoHydrated(page, `/comic/${comic.id}`);
}

When('I open the comic page at 1280 px', async ({ page, ctx }) => {
	await openComicPage(page, comicFrom(ctx));
});

When(
	"I open the comic page at 1280 px and activate the first character's thumbnail for panel 1",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		await openComicPage(page, comic);
		await openCrop(page, comic);
	},
);

Then(
	'each character is a card with its name, {string} and one thumbnail for each of those panels',
	async ({ page, ctx }, appears: string) => {
		const comic = comicFrom(ctx);
		expect(appears).toBe(m.appearsIn({ count: 2 }));
		for (const { name } of comic.characters) {
			const card = characterSection(page, name);
			await expect(card.locator('[data-slot="card"]')).toHaveCount(1);
			await expect(card.getByRole('heading', { name, exact: true })).toBeVisible();
			await expect(card.getByText(appears, { exact: true })).toBeVisible();
			for (const number of [1, 2]) {
				await expect(
					card.getByLabel(thumbnail(comic, name, number), { exact: true }),
				).toBeVisible();
			}
		}
	},
);

Then(
	'every thumbnail is the same small square, with its panel number under it',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const sizes = new Set<string>();
		for (const { name } of comic.characters) {
			for (const number of [1, 2]) {
				const tile = characterTile(page, name, number);
				const control = tile.getByLabel(thumbnail(comic, name, number), { exact: true });
				const box = await control.boundingBox();
				const label = await tile.getByText(String(number), { exact: true }).boundingBox();
				expect(box && label).toBeTruthy();
				if (box && label) {
					sizes.add(`${Math.round(box.width)}x${Math.round(box.height)}`);
					expect(Math.round(box.width)).toBe(Math.round(box.height));
					expect(box.width).toBeLessThanOrEqual(80);
					expect(label.y).toBeGreaterThanOrEqual(box.y + box.height);
				}
			}
		}
		expect([...sizes]).toHaveLength(1);
	},
);

Then(
	'a dialog shows the panel image with the crop marked, the full-body crop, a link to panel 1 and a "Fix crop" button',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const { name } = firstCharacter(comic);
		const title = comic.panels[0]?.editorialTitle ?? '';
		const params = { name, number: 1, title };
		const dialog = cropDialog(page);
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('heading', { name: m.characterCropTitle(params) })).toBeVisible();
		const panelImage = dialog.getByRole('img', { name: m.characterPanelImageAlt(params) });
		await expect(panelImage).toBeVisible();
		// The head and full-body boxes are drawn over the panel image, inside its box.
		const marks = panelImage.locator('xpath=..').locator('span[aria-hidden="true"]');
		await expect(marks).toHaveCount(2);
		await expect(dialog.getByRole('img', { name: m.characterFullAlt(params) })).toBeVisible();
		await expect(
			dialog.getByRole('link', { name: m.characterOpenPanel({ number: 1, title }) }),
		).toHaveAttribute('href', `/comic/${comic.id}/${comic.panels[0]?.id}`);
		await expect(dialog.getByRole('button', { name: m.fixCharacterCrop(params) })).toBeVisible();
	},
);

Then('Escape closes it and focus is back on the thumbnail', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await page.keyboard.press('Escape');
	await expect(cropDialog(page)).toBeHidden();
	await expect(
		page.getByLabel(thumbnail(comic, firstCharacter(comic).name, 1), { exact: true }),
	).toBeFocused();
});

Then(
	`each character's thumbnail for such a panel says "No crop yet" and offers to preview the crop`,
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		for (const character of comic.characters) {
			const numbers = comic.panels.flatMap((panel, index) =>
				panel.image?.portrait?.characters?.some(({ id }) => id === character.id) &&
				!character.images.some(({ panelId }) => panelId === panel.id)
					? [index + 1]
					: [],
			);
			expect(numbers.length).toBeGreaterThan(0);
			for (const number of numbers) {
				const tile = characterTile(page, character.name, number);
				await expect(tile.getByText(m.characterCropMissing(), { exact: true })).toBeVisible();
				await expect(
					tile.getByRole('button', {
						name: m.characterPreviewCrop({ name: character.name, number }),
					}),
				).toBeVisible();
				// A placeholder, not an empty or broken image.
				await expect(tile.locator('img')).toHaveCount(0);
			}
		}
	},
);

Given('only its first panel has an image', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const [panel] = comic.panels;
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel`);
	}
	await generatePanelImage(page, comic.id, panel.id);
	ctx.comic = await storedComic(page, comic.id);
});

const characterCard = (page: Page, comic: Comic) =>
	characterSection(page, firstCharacter(comic).name);

async function pressThisIsNot(page: Page, comic: Comic) {
	const button = cropDialog(page).getByRole('button', {
		name: m.thisIsNotCharacter({ name: firstCharacter(comic).name }),
	});
	// Fail here, clearly, when the button is missing, instead of tabbing until the timeout.
	await expect(button).toBeVisible();
	await activate(page, button);
	// Wait for the dialog to take focus: a Tab sent before that leaves it, and the Cancel
	// button is never reached (CI flake on #447).
	return focusedAlertDialog(page);
}

When('I press {string} and then {string}', async ({ page, ctx }, label: string, then: string) => {
	const comic = comicFrom(ctx);
	expect(label).toBe('This is not <name>');
	expect(then).toBe(m.cancel());
	const confirm = await pressThisIsNot(page, comic);
	await activate(page, confirm.getByRole('button', { name: then, exact: true }));
	await expect(confirm).toBeHidden();
});

Then(
	'the dialog still shows the crop and the card still says {string}',
	async ({ page, ctx }, appears: string) => {
		const comic = comicFrom(ctx);
		const { name } = firstCharacter(comic);
		const title = comic.panels[0]?.editorialTitle ?? '';
		await expect(cropDialog(page)).toBeVisible();
		await expect(
			cropDialog(page).getByRole('img', { name: m.characterFullAlt({ name, number: 1, title }) }),
		).toBeVisible();
		expect(appears).toBe(m.appearsIn({ count: 2 }));
		await expect(characterCard(page, comic).getByText(appears, { exact: true })).toBeVisible();
	},
);

When(
	"I say the first character's crop in panel 1 is not them and confirm with {string}",
	async ({ page, ctx }, confirmLabel: string) => {
		const comic = comicFrom(ctx);
		expect(confirmLabel).toBe(m.confirmDeletion());
		await openComicPage(page, comic);
		await openCrop(page, comic);
		const confirm = await pressThisIsNot(page, comic);
		await activate(page, confirm.getByRole('button', { name: confirmLabel, exact: true }));
		await expect(confirm).toBeHidden();
	},
);

async function expectOnlyPanel2(page: Page, comic: Comic, appears: string) {
	const { name } = firstCharacter(comic);
	const card = characterCard(page, comic);
	expect(appears).toBe(m.appearsInOne());
	await expect(card.getByText(appears, { exact: true })).toBeVisible();
	await expect(card.getByLabel(thumbnail(comic, name, 2), { exact: true })).toBeVisible();
	await expect(card.getByLabel(thumbnail(comic, name, 1), { exact: true })).toHaveCount(0);
}

Then(
	"the dialog closes and the character's card says {string} with only the thumbnail for panel 2",
	async ({ page, ctx }, appears: string) => {
		await expect(cropDialog(page)).toBeHidden();
		await expectOnlyPanel2(page, comicFrom(ctx), appears);
	},
);

Then('the change is still there after I reload the page', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${comic.id}`);
	await expectOnlyPanel2(page, comic, m.appearsInOne());
});

Then("the character's card says {string}", async ({ page, ctx }, text: string) => {
	expect(text).toBe(m.characterNoImages());
	await expect(cropDialog(page)).toBeHidden();
	await expect(characterCard(page, comicFrom(ctx)).getByText(text, { exact: true })).toBeVisible();
});

Then("the character's lines in that panel show no head image", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const { id, name } = firstCharacter(comic);
	const panel = comic.panels[0];
	expect(
		panel?.dialogue.some(({ characterId }) => characterId === id),
		'the character has a line in panel 1',
	).toBe(true);
	const lines = page.getByRole('list', { name: m.dialogues() });
	await expect(lines).toBeVisible();
	await expect(lines.getByRole('img', { name })).toHaveCount(0);
});

When('I open panel 3 to make its image', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const panel = comic.panels[2];
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel 3`);
	}
	await gotoPanel(page, comic.id, panel.id);
});

Then(
	'the reference images for the first character offer panel 2 but not panel 1',
	async ({ page, ctx }) => {
		const { name } = firstCharacter(comicFrom(ctx));
		await expect(referenceOption(page, name, 2)).toBeVisible();
		await expect(referenceOption(page, name, 1)).toHaveCount(0);
	},
);
