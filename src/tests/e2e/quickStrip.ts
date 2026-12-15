import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { CreatePage } from '../../routes/(local)/comic/create/test/utils/createPage';
import { storedComic } from './createdComic';
import { chooseRadio } from './keyboard';
import { startChoice } from './writtenComic';

export const ARTICLE_COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

export const quickStripRadio = (page: Page) =>
	startChoice(page).getByRole('radio', { name: m.createComicQuickStrip(), exact: true });

/** Open the create page and choose "Quick strip", as a user does. */
export async function chooseQuickStrip(page: Page) {
	const createPage = await new CreatePage(page).goto();
	// Fail here, clearly, when the choice is missing, instead of tabbing 80 times.
	await expect(startChoice(page)).toBeVisible();
	await chooseRadio(page, startChoice(page), m.createComicQuickStrip());
	await expect(quickStripRadio(page)).toBeChecked();
	return createPage;
}

/** Fill the quick form from an article or a story, in the given style, without pressing the button. */
export async function fillQuickStrip(
	page: Page,
	{ url, story, style }: { url?: string; story?: string; style?: string },
) {
	const createPage = await chooseQuickStrip(page);
	if (url !== undefined) {
		await createPage.fillUrl(url);
	}
	if (story !== undefined) {
		await createPage.pasteStory(story);
	}
	if (style !== undefined) {
		await createPage.chooseStyle(style);
	}
	return createPage;
}

/**
 * The page opens only after every panel image is saved (`commitQuickStrip`), so this wait is the
 * images' time too; a loaded runner took longer than the default 5 s (CI run 49505890673).
 */
const QUICK_STRIP_SAVED_TIMEOUT = 30_000;

/** Make a quick strip and return it as stored, once every panel image has been saved. */
export async function makeQuickStrip(
	page: Page,
	source: { url?: string; story?: string; style?: string },
) {
	const createPage = await fillQuickStrip(page, source);
	await createPage.submit();
	await expect(page).toHaveURL(ARTICLE_COMIC_URL, { timeout: QUICK_STRIP_SAVED_TIMEOUT });
	const id = page.url().split('/').at(-1) ?? '';
	await expect
		.poll(async () => (await storedComic(page, id)).panels.every((panel) => panel.image))
		.toBe(true);
	return storedComic(page, id);
}
