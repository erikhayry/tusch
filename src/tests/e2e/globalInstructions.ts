import { expect, type Page } from '@playwright/test';
import { CreatePage as SettingsPage } from '../../routes/settings/test/utils/createPage';
import { createComic, storedComic } from './createdComic';

export const RATE_LIMIT_MESSAGE = 'AI provider rate limit reached, try again shortly';

/** Marker the mock gateway turns into a rate-limit error when it appears in any prompt. */
export const RATE_LIMIT_MARKER = 'mock-error:rate-limit';

/**
 * Create a comic through the UI, as a user does, and return its id and first panel id.
 * Do this before saving a failing marker as global instructions.
 */
export async function createComicThroughUi(
	page: Page,
): Promise<{ comicId: string; panelId: string }> {
	const comicId = await createComic(page);
	const [panel] = (await storedComic(page, comicId)).panels;
	expect(panel).toBeDefined();
	return { comicId, panelId: panel.id };
}

/** Save global instructions on /settings through the UI. */
export async function saveGlobalInstructions(page: Page, text: string): Promise<void> {
	const settingsPage = await new SettingsPage(page).goto();
	await settingsPage.saveGlobalInstructions(text);
	await page.reload();
	await expect(settingsPage.globalInstructionsInput).toHaveValue(text);
}

/** Number of comics in local storage. */
export function storedComicCount(page: Page): Promise<number> {
	return page.evaluate(
		() => JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}').comics.length,
	);
}
