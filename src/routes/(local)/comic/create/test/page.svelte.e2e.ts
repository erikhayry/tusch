import { m } from '#lib/paraglide/messages.js';
import { rawComic } from '../../../../../tests/e2e/rawComic';
import { expect, test, type Page } from '@playwright/test';
import { createComicWithoutImages } from '../../../../../tests/e2e/createdComic';
import { CreatePage } from './utils/createPage';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';

const STORY_FIRST_LINE = 'A lighthouse keeper finds a message in a bottle.';
const STORY = `${STORY_FIRST_LINE}\nIt leads her to a hidden cove.`;
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

test.describe('provider failures', { tag: '@REQ-009' }, () => {
	for (const [kind, message] of [
		['auth', 'API key is invalid or rejected'],
		['rate-limit', 'AI provider rate limit reached, try again shortly'],
		['upstream', 'AI provider request failed (HTTP 500): boom'],
	] as const) {
		test(`shows a readable message for ${kind} failures`, async ({ page }) => {
			const createPage = await new CreatePage(page).goto();

			await createPage.fillUrl(`https://example.com/mock-error:${kind}`);
			await createPage.submit();

			await expect(createPage.error).toContainText(message);
			await expect(createPage.error).not.toContainText('{');
			await expect(createPage.error).not.toContainText('Internal Error');
			await expect(page).toHaveURL(/\/comic\/create$/);
		});
	}
});

test(
	'shows progress and posts once while a request runs',
	{ tag: '@REQ-032' },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		let posts = 0;
		await page.route('**/comic/create?/create-comic', async (route) => {
			posts += 1;
			await new Promise((resolve) => setTimeout(resolve, 1500));
			await route.continue();
		});

		await createPage.fillUrl('https://example.com/article');
		await createPage.submit();
		// The dialog makes the page behind it inert, so there is no second submit to make.
		await expect(page.getByRole('dialog', { name: m.creatingComicTitle() })).toBeVisible();

		await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
		await expect(page.getByTestId('loader-test-id')).toHaveText('');
		expect(posts).toBe(1);
	},
);

test.describe('a story-only comic', () => {
	async function createStoryComic(page: Page) {
		const createPage = await new CreatePage(page).goto();
		await createPage.pasteStory(STORY);
		await createPage.submit();
		await expect(page).toHaveURL(COMIC_URL);
	}

	test('shows the story and no source in the raw view', { tag: '@REQ-027' }, async ({ page }) => {
		await createStoryComic(page);

		await gotoHydrated(page, `${new URL(page.url()).pathname}/raw`);

		const raw = await rawComic(page);
		expect(raw.story).toBe(STORY);
		expect(raw).not.toHaveProperty('source');
	});
});

test(
	'comics stored before stories existed load normally and show their link',
	{ tag: '@REQ-026' },
	async ({ page }) => {
		// A comic made through the UI, stored again as a version 1 snapshot from before stories.
		const legacy = { ...(await createComicWithoutImages(page)), source: 'https://example.com/old' };
		await page.evaluate((comic) => {
			localStorage.setItem('comics_db', JSON.stringify({ version: 1, comics: [comic] }));
		}, legacy);

		await gotoHydrated(page, `/comic/${legacy.id}`);

		await expect(page.getByRole('link', { name: legacy.source })).toBeVisible();
		expect(await page.evaluate(() => localStorage.getItem('comics_db_invalid'))).toBeNull();
	},
);
