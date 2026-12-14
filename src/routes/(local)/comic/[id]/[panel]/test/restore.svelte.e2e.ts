import { expect, test, type Locator, type Page } from '@playwright/test';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { panelImageSrc } from '../../../../../../tests/e2e/storage';
import { PanelPage } from './utils/panelPage';

/** A made comic's first panel, its page open, with image A generated through the UI. */
type Opened = { panelPage: PanelPage; comicId: string; panelId: string; a: string };

/**
 * Open a made comic's first panel with image A, which has nothing to restore. "portrait"
 * gives A one variant, so "Remove image" is offered (REQ-279-2).
 */
async function openWithImage(page: Page, format: 'both' | 'portrait' = 'both'): Promise<Opened> {
	const { panelPage, comicId, panelId } = await PanelPage.openWithImage(page, format);
	const a = await panelImageSrc(page, comicId, panelId);
	if (!a) {
		throw new Error('Expected a stored panel image');
	}
	return { panelPage, comicId, panelId, a };
}

/** Generate a new image and wait until the stored image changed; returns its src. */
async function generate({ panelPage, comicId, panelId }: Opened, button: Locator) {
	const { page } = panelPage;
	const before = await panelImageSrc(page, comicId, panelId);
	await activate(page, button);
	await expect.poll(() => panelImageSrc(page, comicId, panelId)).not.toBe(before);
	const src = await panelImageSrc(page, comicId, panelId);
	if (!src) {
		throw new Error('Expected a stored panel image');
	}
	return src;
}

/** Replace the current image with a new one; returns the new src. */
async function replace(opened: Opened): Promise<string> {
	const src = await generate(opened, opened.panelPage.replaceImageButton);
	// Fail here, clearly, when the feature is missing, instead of tabbing 80 times later.
	await expect(opened.panelPage.restoreImageButton).toBeVisible();
	return src;
}

test(
	'shows the loader while restoring and ignores a second activation',
	{ tag: '@REQ-032' },
	async ({ page }) => {
		const opened = await openWithImage(page);
		const { panelPage } = opened;
		const b = await replace(opened);
		// Slow file removal so the restore is still running when the second key press arrives.
		await page.evaluate(() => {
			const removed: string[] = [];
			(window as unknown as { __removed: string[] }).__removed = removed;
			const original = FileSystemDirectoryHandle.prototype.removeEntry;
			FileSystemDirectoryHandle.prototype.removeEntry = async function (name, options) {
				removed.push(name);
				await new Promise((resolve) => setTimeout(resolve, 1000));
				return original.call(this, name, options);
			};
		});

		await activate(page, panelPage.restoreImageButton);
		await page.keyboard.press('Enter');

		await expect(page.getByRole('progressbar')).toBeVisible();
		await expect(page.getByRole('progressbar')).toBeHidden();
		await expect(panelPage.restoreImageButton).toBeHidden();
		const removed = await page.evaluate(
			() => (window as unknown as { __removed: string[] }).__removed,
		);
		expect(removed.filter((name) => name === b)).toHaveLength(1);
	},
);
