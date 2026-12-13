import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { addPanelDialog, openAddPanel } from '../../../../../../../tests/e2e/addPanel';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../../tests/e2e/keyboard';
import {
	addCaptionToPanel,
	addPanelSubmit,
	addSpeechBubble,
	addWrittenPanel,
	FIRST_SCENE,
	MIRA_LOOK,
	writeComicWithPanels,
	writtenPanelScene,
} from '../../../../../../../tests/e2e/writtenComic';
import {
	formParts,
	makePanelImage,
	expectImageSaved,
	sentCharacters,
} from '../utils/characterLook';
import { gotoPanel } from '../utils/characterReferences';

const CAPTION = "The map was her grandmother's";
const BUBBLE = 'This map is older than the house';
const SECOND_SCENE = 'The cat steals the map';

const panelAt = (ctx: Ctx, index: number) => {
	const panel = comicFrom(ctx).panels[index];
	if (!panel) {
		throw new Error(`the comic has no panel ${index + 1}`);
	}
	return panel;
};

const sceneCard = (page: Page) =>
	page.getByRole('heading', { name: m.scene(), exact: true }).locator('xpath=..');

Given(
	'I wrote a comic myself with the character {string} and one panel',
	async ({ page, ctx }, name: string) => {
		ctx.comic = await writeComicWithPanels(page, {
			character: { name, look: MIRA_LOOK },
			scenes: [FIRST_SCENE],
		});
	},
);

Given('I wrote a comic myself with one panel', async ({ page, ctx }) => {
	ctx.comic = await writeComicWithPanels(page, { scenes: [FIRST_SCENE] });
});

Given(
	'I wrote a comic myself with the character {string}, who looks {string}, and one panel with a caption and a speech bubble',
	async ({ page, ctx }, name: string, look: string) => {
		const comic = await writeComicWithPanels(page, {
			character: { name, look },
			scenes: [FIRST_SCENE],
		});
		await gotoPanel(page, comic.id, comic.panels[0]?.id ?? '');
		await addCaptionToPanel(page, CAPTION);
		await addSpeechBubble(page, name, BUBBLE);
		ctx.comic = await storedComic(page, comic.id);
	},
);

Given(
	'I wrote a comic myself with the character {string}, who looks {string}, and two panels',
	async ({ page, ctx }, name: string, look: string) => {
		ctx.comic = await writeComicWithPanels(page, {
			character: { name, look },
			scenes: [FIRST_SCENE, SECOND_SCENE],
		});
	},
);

When('I press "Add panel" on the comic page', async ({ page }) => {
	await openAddPanel(page, page.getByRole('button', { name: m.addPanel(), exact: true }));
});

When('I add a panel with {string}', async ({ page, ctx }, scene: string) => {
	await addWrittenPanel(page, comicFrom(ctx).id, scene);
});

When(
	'I press "Add panel" and add it with "What happens in the picture?" empty',
	async ({ page }) => {
		await openAddPanel(page, page.getByRole('button', { name: m.addPanel(), exact: true }));
		// Skip the browser's own validation so the app's check is what answers.
		await addPanelDialog(page)
			.locator('form')
			.evaluate((form) => {
				form.setAttribute('novalidate', '');
			});
		await expect(writtenPanelScene(page)).toBeVisible();
		await typeInto(page, writtenPanelScene(page), '');
		await activate(page, addPanelSubmit(page));
	},
);

Then(
	'its page shows {string} as the scene, with no time of day, season or year',
	async ({ page, ctx }, scene: string) => {
		const comic = await storedComic(page, comicFrom(ctx).id);
		const [panel] = comic.panels;
		expect(panel?.visualDescription).toBe(scene);
		await gotoPanel(page, comic.id, panel?.id ?? '');
		await expect(sceneCard(page).getByText(scene, { exact: true })).toBeVisible();
		for (const label of [m.timeOfDay(), m.season(), m.year()]) {
			await expect(page.getByText(`${label}:`)).toHaveCount(0);
		}
		expect(panel).not.toHaveProperty('year');
		expect(panel).not.toHaveProperty('season');
		expect(panel).not.toHaveProperty('timeOfDay');
	},
);

Then('the field says {string} and no panel is added', async ({ page, ctx }, message: string) => {
	expect(message).toBe(m.writtenPanelSceneRequired());
	await expect(writtenPanelScene(page)).toHaveAccessibleDescription(new RegExp(message));
	await expect(addPanelDialog(page)).toBeVisible();
	expect((await storedComic(page, comicFrom(ctx).id)).panels).toEqual([]);
});

When(
	'I open the panel and add a speech bubble for {string} saying {string}',
	async ({ page, ctx }, name: string, text: string) => {
		await gotoPanel(page, comicFrom(ctx).id, panelAt(ctx, 0).id);
		await addSpeechBubble(page, name, text);
	},
);

const dialogueLine = (page: Page, name: string, text: string) =>
	page
		.getByRole('list', { name: m.dialogues() })
		.getByRole('listitem')
		.filter({ hasText: name })
		.filter({ hasText: text });

Then(
	'the panel shows {word} saying {string}, also after I reload the page',
	async ({ page, ctx }, name: string, text: string) => {
		await expect(dialogueLine(page, name, text)).toBeVisible();
		await page.reload();
		await expect(dialogueLine(page, name, text)).toBeVisible();
		const stored = await storedComic(page, comicFrom(ctx).id);
		const mira = stored.characters.find((character) => character.name === name);
		expect(stored.panels[0]?.dialogue).toEqual([{ characterId: mira?.id, text }]);
	},
);

Then('the comic reader shows it as her speech bubble', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}/view`);
	const bubble = page
		.getByRole('listitem')
		.filter({ hasText: BUBBLE, has: page.locator('strong') });
	await expect(bubble.getByText('Mira', { exact: true })).toBeVisible();
	await expect(bubble.getByText(BUBBLE)).toBeVisible();
});

When('I edit its scene to {string}', async ({ page, ctx }, scene: string) => {
	await gotoPanel(page, comicFrom(ctx).id, panelAt(ctx, 0).id);
	const edit = page.getByRole('button', { name: m.editScene(), exact: true });
	await expect(edit).toBeVisible();
	await activate(page, edit);
	const field = page.getByRole('textbox', { name: m.editScene(), exact: true });
	await expect(field).toBeVisible();
	await typeInto(page, field, scene);
	// Enter submits the popover's form, whatever its save button is called.
	await page.keyboard.press('Enter');
});

Then('the panel shows {string} as the scene', async ({ page, ctx }, scene: string) => {
	await expect(sceneCard(page).getByText(scene, { exact: true })).toBeVisible();
	await expect
		.poll(async () => (await storedComic(page, comicFrom(ctx).id)).panels[0]?.visualDescription)
		.toBe(scene);
});

When("I make the panel's image", async ({ page, ctx }) => {
	const panel = panelAt(ctx, 0);
	const body = await makePanelImage(page, comicFrom(ctx).id, panel.id, {});
	ctx.panelImageRequest = { body };
	await expectImageSaved(page, comicFrom(ctx).id, panel.id);
});

Then('the image shows', async ({ page }) => {
	await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
});

Then(
	"the AI was given the scene, the caption, the speech bubble and Mira's look exactly as I wrote them, and no place, year, season or time of day",
	async ({ ctx }) => {
		const body = ctx.panelImageRequest?.body ?? '';
		const field = formParts(body).find(({ name }) => name === 'panel');
		expect(field, 'the request has a panel field').toBeDefined();
		const panel = JSON.parse(field?.value ?? '{}');
		const stored = comicFrom(ctx);
		const mira = stored.characters.find(({ name }) => name === 'Mira');
		expect(panel.visualDescription).toBe(FIRST_SCENE);
		expect(panel.captions).toEqual([CAPTION]);
		expect(panel.dialogue).toEqual([{ characterId: mira?.id, text: BUBBLE }]);
		for (const key of ['place', 'year', 'season', 'timeOfDay']) {
			expect(panel[key] ?? '', `no ${key} is sent`).toBe('');
		}
		const sent = sentCharacters(body).find(({ name }) => name === 'Mira');
		expect(sent?.look).toBe(MIRA_LOOK);
		expect(sent?.description, 'no AI description competes with the look').toBeUndefined();
	},
);

Then("the AI gets Mira's look exactly as I wrote it", async ({ page, ctx }) => {
	const sent = sentCharacters(ctx.panelImageRequest?.body ?? '').find(
		({ name }) => name === 'Mira',
	);
	expect(sent?.look).toBe(MIRA_LOOK);
	expect(sent?.description, 'the instruction did not give her an AI description').toBeUndefined();
	const stored = (await storedComic(page, comicFrom(ctx).id)).characters.find(
		({ name }) => name === 'Mira',
	);
	expect(stored?.look).toBe(MIRA_LOOK);
});
