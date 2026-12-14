import { expect, test } from '@playwright/test';
import { createComicWithoutImages } from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';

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
