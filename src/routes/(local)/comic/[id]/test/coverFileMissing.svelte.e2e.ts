import { expect, test } from '@playwright/test';
import { createCompleteComic } from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';

// The exploring robot (REQ-383-1) found this: a comic deleted in another tab left its
// cover's file gone from OPFS, and the cover form's preview read it without a handler,
// so the comic page threw an uncaught NotFoundError. The page must open and show the
// comic without an error.
test(
	'a comic page opens when its cover file is missing from storage',
	{ tag: '@REQ-011' },
	async ({ page }) => {
		const comic = await createCompleteComic(page);
		const coverFiles = [comic.cover?.portrait?.src, comic.cover?.landscape?.src].filter(
			(name): name is string => name !== undefined,
		);
		expect(coverFiles.length).toBeGreaterThan(0);
		await page.evaluate(async (names) => {
			const root = await navigator.storage.getDirectory();
			for (const name of names) {
				await root.removeEntry(name);
			}
		}, coverFiles);

		const errors: Error[] = [];
		page.on('pageerror', (error) => errors.push(error));
		await gotoHydrated(page, `/comic/${comic.id}`);

		await expect(page.getByRole('heading', { level: 1, name: comic.title })).toBeVisible();
		expect(errors).toEqual([]);
	},
);
