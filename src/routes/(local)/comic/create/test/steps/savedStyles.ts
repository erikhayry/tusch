import { CREATE_COVER_IMAGE_ACTION } from '#lib/features/comics/contracts/createCoverImage.ts';
import { CREATE_PANEL_IMAGE_ACTION } from '#lib/features/panels/contracts/createPanelImage.ts';
import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { COMIC_STYLES } from '../../../../../../tests/e2e/comicStyles';
import { confirmDeletion, focusedAlertDialog } from '../../../../../../tests/e2e/confirm';
import { deleteCover } from '../../../../../../tests/e2e/cover';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate, tabTo } from '../../../../../../tests/e2e/keyboard';
import { CreatePage } from '../utils/createPage';
import { expectSettingsShowStyle } from './customStyle';
import { button, frame, generateFrom, GENERATE, picture, typeWords } from './generateStyle';

const WORDS = 'moody 90s neon cyberpunk';
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const ARTICLE = 'https://example.com/article';
/** Presets come first, then the saved styles, then Custom (the last card). */
const SAVED_INDEX = COMIC_STYLES().length;

const cardGroup = (page: Page) => page.getByRole('group', { name: m.comicStyles() });
const radios = (page: Page) => cardGroup(page).getByRole('radio');
const savedRadio = (page: Page) => radios(page).nth(SAVED_INDEX);
const customRadio = (page: Page) => page.locator('#style-custom');

const saveButton = (page: Page) => page.getByRole('button', { name: m.saveStyle(), exact: true });
const deleteButton = (page: Page) => page.getByRole('button', { name: m.deleteStyle() });

/** The text of a card's label: its name, its description and what else it shows. */
async function cardText(page: Page, index: number) {
	const id = await radios(page).nth(index).getAttribute('id');
	return (await page.locator(`label[for="${id}"]`).innerText()).trim();
}

async function chooseGenerated(page: Page) {
	const createPage = await new CreatePage(page).goto();
	await createPage.chooseStyle(m.styleCustom());
	return generateFrom(page, GENERATE, WORDS);
}

/** Generate a style from `WORDS` and save it; the form holds the new card, chosen. */
async function saveGeneratedStyle(
	page: Page,
	ctx: { generatedStyle?: object; savedStyleCard?: string },
) {
	const description = await chooseGenerated(page);
	await expect(saveButton(page)).toBeVisible();
	await activate(page, saveButton(page));
	await expect(radios(page)).toHaveCount(COMIC_STYLES().length + 2);
	await expect(savedRadio(page)).toBeChecked();
	ctx.generatedStyle = { words: WORDS, description };
	ctx.savedStyleCard = await cardText(page, SAVED_INDEX);
	return description;
}

/** Arrow from the chosen card until the saved one is chosen. */
async function chooseSavedCard(page: Page) {
	await tabTo(page, cardGroup(page).getByRole('radio', { checked: true }));
	for (let tries = 0; tries < COMIC_STYLES().length + 2; tries++) {
		if (await savedRadio(page).isChecked()) {
			return;
		}
		await page.keyboard.press('ArrowRight');
	}
	await expect(savedRadio(page)).toBeChecked();
}

Given(
	'I generated a style from {string} on the "Create New Comic" page',
	async ({ page, ctx }, words: string) => {
		const createPage = await new CreatePage(page).goto();
		await createPage.chooseStyle(m.styleCustom());
		ctx.generatedStyle = { words, description: await generateFrom(page, GENERATE, words) };
	},
);

When('I press the "Save style" button', async ({ page }) => {
	await expect(saveButton(page)).toBeVisible();
	await activate(page, saveButton(page));
});

Then(
	`a card with the style's name, its description and its example picture appears after "Ukiyo-e" and before "Custom", and it is chosen`,
	async ({ page, ctx }) => {
		await expect(radios(page)).toHaveCount(COMIC_STYLES().length + 2);
		const names = COMIC_STYLES().map(({ name }) => name);
		await expect(radios(page).nth(SAVED_INDEX - 1)).toHaveAccessibleName(
			new RegExp(`^${names[SAVED_INDEX - 1]}`),
		);
		await expect(radios(page).nth(SAVED_INDEX + 1)).toHaveAccessibleName(
			new RegExp(`^${m.styleCustom()}`),
		);
		const saved = savedRadio(page);
		await expect(saved).toBeChecked();
		const label = page.locator(`label[for="${await saved.getAttribute('id')}"]`);
		await expect(label).toContainText(ctx.generatedStyle?.description ?? '');
		await expect(label.locator('img')).toBeVisible();
		await expect(label.locator('img')).toHaveAttribute('alt', '');
		const text = await cardText(page, SAVED_INDEX);
		const name = text.split('\n')[0].trim();
		expect(name, "the card's name").not.toBe('');
		expect(name).not.toBe(m.styleCustom());
		ctx.savedStyleCard = text;
	},
);

Then(
	'the "Custom" card is back to an empty frame with an empty "Describe your style"',
	async ({ page }) => {
		await expect(picture(page)).toHaveCount(0);
		await expect(frame(page)).toBeVisible();
		// Arrow to Custom to see its text area, then back to the saved card.
		await page.keyboard.press('ArrowRight');
		await expect(customRadio(page)).toBeChecked();
		await expect(new CreatePage(page).customStyleInput).toHaveValue('');
		await page.keyboard.press('ArrowLeft');
		await expect(savedRadio(page)).toBeChecked();
	},
);

Then('the card is still there after I reload the page', async ({ page, ctx }) => {
	await gotoHydrated(page, '/comic/create');
	await expect(radios(page)).toHaveCount(COMIC_STYLES().length + 2);
	expect(await cardText(page, SAVED_INDEX)).toBe(ctx.savedStyleCard);
	const id = await savedRadio(page).getAttribute('id');
	await expect(page.locator(`label[for="${id}"] img`)).toBeVisible();
});

When(
	'I choose the "Custom" comic style on the "Create New Comic" page and type my own description',
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		await createPage.chooseStyle(m.styleCustom());
		await typeWords(page, 'my own words about a style');
	},
);

Then('there is no "Save style" button', async ({ page }) => {
	await expect(button(page, GENERATE)).toBeVisible();
	await expect(saveButton(page)).toHaveCount(0);
});

When('I press the "Generate style" button', async ({ page }) => {
	await activate(page, button(page, GENERATE));
	await expect(button(page, m.generateStyleAgain())).toBeVisible();
});

Then('"Save style" appears below the description', async ({ page }) => {
	await expect(saveButton(page)).toBeVisible();
	const save = await saveButton(page).boundingBox();
	const field = await new CreatePage(page).customStyleInput.boundingBox();
	expect(save && field && save.y >= field.y + field.height).toBe(true);
});

Given('I saved a style from {string}', async ({ page, ctx }, words: string) => {
	expect(words).toBe(WORDS);
	await saveGeneratedStyle(page, ctx);
});

When(
	'I choose its card and make a comic from the article {string}',
	async ({ page, ctx }, url: string) => {
		const createPage = new CreatePage(page);
		await chooseSavedCard(page);
		await createPage.fillUrl(url);
		await createPage.submit();
		await expect(page).toHaveURL(COMIC_URL);
		ctx.comic = await storedComic(page, page.url().split('/').at(-1) ?? '');
	},
);

Then(
	"the comic's cover and panel images are made with the saved description in place of a preset style",
	async ({ page, ctx, $testInfo }) => {
		$testInfo.setTimeout(60_000);
		const comic = comicFrom(ctx);
		const description = ctx.generatedStyle?.description ?? '';
		expect(description).not.toBe('');
		expect(comic.customStyle).toBe(description);
		const requests: string[] = [];
		for (const action of [CREATE_COVER_IMAGE_ACTION, CREATE_PANEL_IMAGE_ACTION]) {
			page.on('request', (request) => {
				if (request.method() === 'POST' && request.url().includes(`?/${action}`)) {
					requests.push(request.postData() ?? '');
				}
			});
		}
		// The mock gives no image to a prompt without exactly one style, so the images prove the prompt.
		await gotoHydrated(page, `/comic/${comic.id}`);
		await deleteCover(page);
		await activate(page, page.getByRole('button', { name: m.addCover(), exact: true }));
		await expect(page.getByRole('button', { name: m.deleteCover(), exact: true })).toBeVisible();
		await gotoHydrated(page, `/comic/${comic.id}/${comic.panels[0].id}`);
		await activate(page, page.getByRole('button', { name: m.addImage() }));
		await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
		await expect.poll(() => requests.length).toBe(2);
		for (const body of requests) {
			expect(body).toContain(description);
		}
	},
);

Then(
	'its "Comic settings" show the style {string} with that description under it',
	async ({ page, ctx }, style: string) => {
		const comic = comicFrom(ctx);
		expect(comic.style).toBe('custom');
		await expectSettingsShowStyle(page, comic, style);
	},
);

Given(
	'I saved a style from {string} and made a comic in it',
	async ({ page, ctx }, words: string) => {
		expect(words).toBe(WORDS);
		await saveGeneratedStyle(page, ctx);
		const createPage = new CreatePage(page);
		await createPage.fillUrl(ARTICLE);
		await createPage.submit();
		await expect(page).toHaveURL(COMIC_URL);
		ctx.comic = await storedComic(page, page.url().split('/').at(-1) ?? '');
	},
);

/** Open a fresh create page with the saved card chosen, and press its delete button. */
async function openDeleteDialog(page: Page) {
	await new CreatePage(page).goto();
	await chooseSavedCard(page);
	await expect(deleteButton(page)).toBeVisible();
	await activate(page, deleteButton(page));
	return focusedAlertDialog(page);
}

When('I press "Delete style" for it and confirm', async ({ page }) => {
	await openDeleteDialog(page);
	await confirmDeletion(page);
});

Then('its card is gone, also after a reload, and "Anime" is chosen', async ({ page }) => {
	const createPage = new CreatePage(page);
	for (const reload of [false, true]) {
		if (reload) {
			await gotoHydrated(page, '/comic/create');
		}
		await expect(radios(page)).toHaveCount(COMIC_STYLES().length + 1);
		await expect(createPage.styleRadio(m.styleAnime())).toBeChecked();
	}
});

Then(
	'the comic still shows the style {string} with the saved description',
	async ({ page, ctx }, style: string) => {
		const comic = await storedComic(page, comicFrom(ctx).id);
		expect(comic.customStyle).toBe(ctx.generatedStyle?.description);
		await expectSettingsShowStyle(page, comic, style);
	},
);

When('I press "Delete style" for it and cancel', async ({ page }) => {
	const dialog = await openDeleteDialog(page);
	await activate(page, dialog.getByRole('button', { name: m.cancel(), exact: true }));
	await expect(dialog).toBeHidden();
});

Then('its card is still there', async ({ page, ctx }) => {
	await expect(radios(page)).toHaveCount(COMIC_STYLES().length + 2);
	expect(await cardText(page, SAVED_INDEX)).toBe(ctx.savedStyleCard);
});
