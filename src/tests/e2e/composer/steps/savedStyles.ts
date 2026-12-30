// Saved styles: a generated style kept as a card of its own, and deleted from its menu (REQ-604).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { SAVED_STYLES_STORAGE_KEY } from '#lib/features/comics/contracts/saved-style.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { ARTICLE, setUpAi } from '../../createdComic';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { makeCover } from '../../workspace/steps/cover';
import { makeImage } from '../../panelImages';
import { control } from '../../requests';
import { ComposerPage } from '../pages/composerPage';
import { expectStyleFact } from './customStyle';

const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;

/** The saved styles as this browser keeps them. */
const savedStyles = (page: Page) =>
	page.evaluate(
		(key) =>
			JSON.parse(localStorage.getItem(key) ?? '[]') as { name: string; description: string }[],
		SAVED_STYLES_STORAGE_KEY,
	);

const savedCard = (page: Page, ctx: Ctx) =>
	new ComposerPage(page).styleGroup.getByRole('radio', { name: ctx.savedStyle!.name, exact: true });

const styleMenuButton = (page: Page, ctx: Ctx) =>
	page.getByRole('button', { name: m.moreForStyle({ name: ctx.savedStyle!.name }), exact: true });

/** Generates a style on the composer and saves it; the new card is chosen. */
async function saveStyle(page: Page, ctx: Ctx, words: string) {
	await setUpAi(page);
	const composer = new ComposerPage(page);
	await composer.goto();
	await composer.makeStyle(words);
	await activate(page, composer.saveStyle);
	const [style] = await expectSaved(page);
	ctx.savedStyle = style;
	await expect(savedCard(page, ctx)).toHaveAttribute('aria-checked', 'true');
}

async function expectSaved(page: Page) {
	await expect.poll(async () => (await savedStyles(page)).length).toBe(1);
	return savedStyles(page);
}

/** Opens the saved card's menu by keyboard and picks Delete style, which asks first. */
async function chooseDelete(page: Page, ctx: Ctx) {
	const composer = new ComposerPage(page);
	if (!(await composer.submit.isVisible())) {
		await composer.goto();
	}
	await activate(page, styleMenuButton(page, ctx));
	const item = page.getByRole('menuitem', { name: m.deleteStyle(), exact: true });
	await expect(item).toBeVisible();
	if ((await item.getAttribute('data-highlighted')) === null) {
		await page.keyboard.press('ArrowDown');
	}
	await page.keyboard.press('Enter');
	await expect(page.getByRole('alertdialog')).toBeVisible();
}

// REQ-604-1

Given(
	'I generated a style from {string} on the "Create New Comic" page',
	async ({ page, ctx }, words: string) => {
		await setUpAi(page);
		const composer = new ComposerPage(page);
		await composer.goto();
		ctx.typed = words;
		await composer.makeStyle(words);
	},
);

When('I press the {string} button', async ({ page }, name: string) => {
	await activate(page, page.getByRole('button', { name, exact: true }));
});

Then(
	`a card with the style's name, its description and its example picture appears under "Your styles", after "Stained glass" and before "Custom", and it is chosen`,
	async ({ page, ctx }) => {
		const [style] = await expectSaved(page);
		ctx.savedStyle = style;
		const composer = new ComposerPage(page);
		const names = await composer.styleGroup
			.getByRole('radio')
			.evaluateAll((cards) =>
				cards.map((card) => card.querySelector('[id$="-name"]')?.textContent ?? ''),
			);
		expect(names.slice(-3)).toEqual([m.styleStainedGlass(), style!.name, m.styleCustomName()]);
		const card = savedCard(page, ctx);
		await expect(card).toHaveAccessibleDescription(style!.description);
		await expect(card.locator('img')).toBeVisible();
		await expect(card).toHaveAttribute('aria-checked', 'true');
		await expect(card).toBeFocused();
		const heading = composer.styleGroup.getByRole('heading', { name: m.yourStyles() });
		await expect(heading).toBeVisible();
		expect((await heading.boundingBox())!.y).toBeLessThan((await card.boundingBox())!.y);
	},
);

Then(
	'the "Custom" card is back to an empty frame with an empty "Describe your style"',
	async ({ page }) => {
		const composer = new ComposerPage(page);
		await expect(composer.custom.locator('img')).toHaveCount(0);
		await composer.chooseStyle(m.styleCustomName());
		await expect(composer.customStyle).toHaveValue('');
	},
);

Then('the card is still there after I reload the page', async ({ page, ctx }) => {
	await new ComposerPage(page).goto();
	await expect(savedCard(page, ctx)).toBeVisible();
	await expect(savedCard(page, ctx).locator('img')).toBeVisible();
});

// REQ-604-2

When(
	'I choose the {string} comic style on the "Create New Comic" page and type my own description',
	async ({ page }, style: string) => {
		await setUpAi(page);
		const composer = new ComposerPage(page);
		await composer.goto();
		await composer.chooseStyle(style);
		await composer.enter(composer.customStyle, 'Soft watercolour washes with loose pencil lines');
	},
);

Then('there is no "Save style" button', async ({ page }) => {
	await expect(new ComposerPage(page).saveStyle).toHaveCount(0);
});

Then('{string} appears below the description', async ({ page }, name: string) => {
	const composer = new ComposerPage(page);
	const button = page.getByRole('button', { name, exact: true });
	await expect(button).toBeVisible();
	expect((await button.boundingBox())!.y).toBeGreaterThan(
		(await composer.customStyle.boundingBox())!.y,
	);
});

// REQ-604-3, REQ-604-4, REQ-604-5

Given('I saved a style from {string}', async ({ page, ctx }, words: string) => {
	await saveStyle(page, ctx, words);
});

When(
	'I choose its card and make a comic from the article {string}',
	async ({ page, ctx }, url: string) => {
		const composer = new ComposerPage(page);
		await composer.goto();
		ctx.requests = await control(page, 'comic');
		await composer.fill({ source: url, style: ctx.savedStyle!.name });
		await composer.create();
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
		ctx.comicUrl = page.url();
	},
);

Then(
	`the comic's cover and panel images are made with the saved description in place of a preset style`,
	async ({ page, ctx }) => {
		const { description } = ctx.savedStyle!;
		expect(JSON.parse(ctx.requests!.bodies[0]!)).toMatchObject({
			style: 'custom',
			customStyle: description,
		});
		// The mock draws none without exactly one style.
		await makeCover(page, ctx);
		expect(JSON.parse(ctx.requests!.bodies[0]!)).toMatchObject({ customStyle: description });
		const images = await control(page, 'panelImage');
		await makeImage(page, ctx, 1);
		expect(JSON.parse(images.bodies[0]!)).toMatchObject({ customStyle: description });
		ctx.typed = description;
	},
);

Then(
	'its Cover and settings show the style {string} with that description under it',
	async ({ page, ctx }, style: string) => {
		await expectStyleFact(page, ctx, style, ctx.savedStyle!.description);
	},
);

Given(
	'I saved a style from {string} and made a comic in it',
	async ({ page, ctx }, words: string) => {
		await saveStyle(page, ctx, words);
		const composer = new ComposerPage(page);
		await composer.enter(composer.source, ARTICLE);
		await composer.create();
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
		ctx.comicUrl = page.url();
	},
);

When(`I choose "Delete style" from its card's menu`, async ({ page, ctx }) => {
	await chooseDelete(page, ctx);
});

Then('a dialog says comics already made in it are not changed', async ({ page }) => {
	await expect(page.getByRole('alertdialog')).toContainText(m.deleteStyleDescription());
});

When('I confirm', async ({ page }) => {
	const dialog = page.getByRole('alertdialog');
	await activate(page, dialog.getByRole('button', { name: m.deleteStyle(), exact: true }));
	await expect(dialog).toHaveCount(0);
});

Then(
	'its card is gone, also after a reload, and {string} is chosen',
	async ({ page, ctx }, style: string) => {
		const composer = new ComposerPage(page);
		await expect(savedCard(page, ctx)).toHaveCount(0);
		await expect.poll(() => savedStyles(page)).toEqual([]);
		await composer.goto();
		await expect(savedCard(page, ctx)).toHaveCount(0);
		await expect(
			composer.styleGroup.getByRole('radio', { name: style, exact: true }),
		).toHaveAttribute('aria-checked', 'true');
	},
);

Then(
	'the comic still shows the style {string} with the saved description',
	async ({ page, ctx }, style: string) => {
		const library = new LibraryPage(page);
		await library.goto();
		await expect(library.tiles.first()).toContainText(style);
		await expectStyleFact(page, ctx, style, ctx.savedStyle!.description);
	},
);

When('I press "Delete style" for it and cancel', async ({ page, ctx }) => {
	await chooseDelete(page, ctx);
	await activate(page, page.getByRole('alertdialog').getByRole('button', { name: m.cancel() }));
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	// Focus goes back to the menu button that started it.
	await expect(styleMenuButton(page, ctx)).toBeFocused();
});

Then('its card is still there', async ({ page, ctx }) => {
	await expect(savedCard(page, ctx)).toBeVisible();
	await expect.poll(async () => (await savedStyles(page)).length).toBe(1);
});
