import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { createComicWithoutImages } from '../../../../../tests/e2e/createdComic';
import { CreatePage } from './utils/createPage';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';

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
