import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { panelImageSrc, storedFiles } from '../../../../../../tests/e2e/storage';
import { PanelPage } from './utils/panelPage';
import { confirmDeletion } from '../../../../../../tests/e2e/confirm';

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

/** Wait until none of the given files remain in OPFS. */
async function expectFilesGone(page: Page, names: string[]) {
	await expect
		.poll(async () => {
			const files = await storedFiles(page);
			return names.some((name) => files.includes(name));
		})
		.toBe(false);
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
	'removing the image drops the kept previous image too',
	{ tag: ['@REQ-025'] },
	async ({ page }) => {
		const opened = await openWithImage(page);
		const { a, panelPage, comicId, panelId } = opened;
		const b = await replace(opened);
		expect(await storedFiles(page)).toContain(a);

		// Two variants: no plain "Remove image" yet (REQ-279-2). Removing one leaves that button.
		await activate(page, page.getByRole('button', { name: m.removeLandscapeImage(), exact: true }));
		await confirmDeletion(page);
		await expect(panelPage.deleteImageButton).toBeVisible();

		await activate(page, panelPage.deleteImageButton);
		await confirmDeletion(page);

		await expect(panelPage.createImageButton).toBeVisible();
		await expect(panelPage.restoreImageButton).toBeHidden();
		await expect.poll(() => panelImageSrc(page, comicId, panelId)).toBeUndefined();
		const files = await storedFiles(page);
		expect(files).not.toContain(a);
		expect(files).not.toContain(b);
	},
);

const DELETIONS = [
	{
		title: 'deleting the panel removes both image files',
		url: (comicId: string) => `/comic/${comicId}`,
		button: () => m.deletePanel({ number: 1 }),
	},
	{
		title: 'deleting the comic removes both image files',
		url: () => '/',
		button: (title: string) => m.deleteComic({ title }),
	},
];

for (const { title, url, button } of DELETIONS) {
	test(title, { tag: '@REQ-025' }, async ({ page }) => {
		const opened = await openWithImage(page);
		const b = await replace(opened);
		expect(await storedFiles(page)).toContain(opened.a);
		const comic = await storedComic(page, opened.comicId);

		await gotoHydrated(page, url(comic.id));
		await activate(page, page.getByRole('button', { name: button(comic.title) }));
		await confirmDeletion(page);

		await expectFilesGone(page, [opened.a, b]);
	});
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
