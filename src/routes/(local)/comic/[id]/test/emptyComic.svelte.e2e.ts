import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { createComic } from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';

const PANEL_LIST = 'ul[aria-labelledby="panels"]';

test.describe('the comic page', () => {
	test(
		'a comic with panels has no "Add panel" button on the comic page',
		{ tag: '@REQ-323-2' },
		async ({ page }) => {
			const comicId = await createComic(page);
			await gotoHydrated(page, `/comic/${comicId}`);

			await expect(page.locator(`${PANEL_LIST} > li`).first()).toBeVisible();
			await expect(page.getByRole('button', { name: m.addPanel(), exact: true })).toHaveCount(0);
			await expect(page.getByText(m.noPanelsYet(), { exact: true })).toHaveCount(0);
		},
	);
});
