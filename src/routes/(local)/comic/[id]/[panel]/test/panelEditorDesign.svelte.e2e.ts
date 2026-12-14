import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator } from '@playwright/test';
import { comicWithImage } from '../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { panelImageSrc } from '../../../../../../tests/e2e/storage';
import { gotoPanel } from './utils/characterReferences';

const WIDE = { width: 1280, height: 920 };
// The test makes a comic and two images through the UI.
test.beforeEach(() => {
	test.slow();
});

async function topOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error(`${locator} has no box`);
	}
	return box;
}

test.describe('image section', () => {
	test(
		'"Restore previous image" sits next to Remove',
		{ tag: ['@REQ-279-1', '@REQ-048'] },
		async ({ page }) => {
			await page.setViewportSize(WIDE);
			const { comicId, panelId } = await comicWithImage(page, 'portrait');
			await gotoPanel(page, comicId, panelId);
			const before = await panelImageSrc(page, comicId, panelId);
			await activate(page, page.getByRole('button', { name: m.generateNewImage(), exact: true }));
			await expect.poll(() => panelImageSrc(page, comicId, panelId)).not.toBe(before);

			const restore = page.getByRole('button', { name: m.restorePreviousImage(), exact: true });
			const remove = page.getByRole('button', { name: m.removeImage(), exact: true });
			await expect(restore).toBeVisible();
			const restoreBox = await topOf(restore);
			const removeBox = await topOf(remove);
			expect(Math.abs(restoreBox.y - removeBox.y)).toBeLessThan(removeBox.height);
			const gap = Math.max(
				restoreBox.x - (removeBox.x + removeBox.width),
				removeBox.x - (restoreBox.x + restoreBox.width),
			);
			expect(gap).toBeLessThan(48);
		},
	);
});
