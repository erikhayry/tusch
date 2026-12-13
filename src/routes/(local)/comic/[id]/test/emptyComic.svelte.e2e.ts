import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { createComic, deletePanel, storedComic } from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';
import { addPanelThroughPopup } from '../../../../../tests/e2e/addPanel';

const PANEL_LIST = 'ul[aria-labelledby="panels"]';

/** A user-created comic whose panels have all been deleted on the comic page. */
async function createComicWithoutPanels(page: Page) {
	const comicId = await createComic(page);
	const { panels } = await storedComic(page, comicId);
	for (let remaining = panels.length; remaining > 0; remaining--) {
		await deletePanel(page, comicId, 1);
	}
	await expect.poll(async () => (await storedComic(page, comicId)).panels).toEqual([]);
	await gotoHydrated(page, `/comic/${comicId}`);
	return comicId;
}

test.describe('a comic with no panels', () => {
	test(
		'shows "No panels yet." and an "Add panel" button instead of the empty list and hint',
		{ tag: '@REQ-374-1' },
		async ({ page }) => {
			await createComicWithoutPanels(page);

			await expect(page.getByText(m.noPanelsYet(), { exact: true })).toBeVisible();
			await expect(page.getByRole('button', { name: m.addPanel(), exact: true })).toBeVisible();
			await expect(page.locator(PANEL_LIST)).toHaveCount(0);
			await expect(page.getByText(m.panelStripHint(), { exact: true })).toHaveCount(0);
			await expect(page.getByText(m.panelStripHintNarrow(), { exact: true })).toHaveCount(0);
		},
	);

	test(
		'adds panel 1 with "Add panel", and it is still there after a reload',
		{ tag: '@REQ-374-1' },
		async ({ page }) => {
			const comicId = await createComicWithoutPanels(page);

			await addPanelThroughPopup(
				page,
				page.getByRole('button', { name: m.addPanel(), exact: true }),
			);

			await expect(page.locator(`${PANEL_LIST} > li`)).toHaveCount(1);
			await expect(page.getByRole('button', { name: m.deletePanel({ number: 1 }) })).toBeVisible();
			await expect(page.getByRole('button', { name: m.addPanel(), exact: true })).toHaveCount(0);
			await expect(page.getByText(m.noPanelsYet(), { exact: true })).toHaveCount(0);

			await page.reload();
			await expect(page.locator(`${PANEL_LIST} > li`)).toHaveCount(1);
			await expect(page.getByRole('button', { name: m.addPanel(), exact: true })).toHaveCount(0);
			expect((await storedComic(page, comicId)).panels).toHaveLength(1);
		},
	);

	test(
		'a comic with panels has no "Add panel" button on the comic page',
		{ tag: ['@REQ-374-1', '@REQ-323-2'] },
		async ({ page }) => {
			const comicId = await createComic(page);
			await gotoHydrated(page, `/comic/${comicId}`);

			await expect(page.locator(`${PANEL_LIST} > li`).first()).toBeVisible();
			await expect(page.getByRole('button', { name: m.addPanel(), exact: true })).toHaveCount(0);
			await expect(page.getByText(m.noPanelsYet(), { exact: true })).toHaveCount(0);
		},
	);
});
