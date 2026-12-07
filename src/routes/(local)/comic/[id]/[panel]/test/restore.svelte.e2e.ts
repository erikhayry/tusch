import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { imagesFromPanel, storedComic } from '../../../../../../tests/e2e/createdComic';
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

/** Character crops stored for the panel, across all characters. */
async function panelCrops({ panelPage, comicId, panelId }: Opened) {
	return imagesFromPanel(await storedComic(panelPage.page, comicId), panelId).map((image) => ({
		id: image.id,
		head: image.head.src,
		full: image.full.src,
	}));
}

/** The panel's dialogue lines, as stored. */
async function dialogueLines({ panelPage, comicId, panelId }: Opened) {
	const { panels } = await storedComic(panelPage.page, comicId);
	return panels.find(({ id }) => id === panelId)?.dialogue.length ?? 0;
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

/** The stored image is back to `src`, and nothing is left to restore. */
async function expectRestored({ panelPage, comicId, panelId }: Opened, src: string) {
	await expect.poll(() => panelImageSrc(panelPage.page, comicId, panelId)).toBe(src);
	await expect(panelPage.newImage).toBeVisible();
	await expect(panelPage.restoreImageButton).toBeHidden();
}

test(
	'offers no restore for an image that was never replaced',
	{ tag: '@REQ-048' },
	async ({ page }) => {
		// A freshly generated image on an empty panel has nothing to restore.
		const { panelPage } = await openWithImage(page);

		await expect(panelPage.newImage).toBeVisible();
		await expect(panelPage.restoreImageButton).toBeHidden();
	},
);

test('offers to restore after the image is replaced', { tag: '@REQ-048' }, async ({ page }) => {
	const opened = await openWithImage(page);

	const b = await replace(opened);

	expect(b).not.toBe(opened.a);
	await expect(opened.panelPage.newImage).toBeVisible();
	await expect(opened.panelPage.restoreImageButton).toBeVisible();
});

test('restores the previous image with the keyboard', { tag: '@REQ-048' }, async ({ page }) => {
	const opened = await openWithImage(page);
	await replace(opened);

	await activate(page, opened.panelPage.restoreImageButton);

	// The kept file is referenced again, not copied.
	await expectRestored(opened, opened.a);
	expect(await storedFiles(page)).toContain(opened.a);
});

test(
	'keeps the restorable image across a reload',
	{ tag: ['@REQ-048', '@REQ-022'] },
	async ({ page }) => {
		const opened = await openWithImage(page);
		await replace(opened);

		await page.reload();

		await expect(opened.panelPage.newImage).toBeVisible();
		await expect(opened.panelPage.restoreImageButton).toBeVisible();

		await activate(page, opened.panelPage.restoreImageButton);

		await expectRestored(opened, opened.a);
	},
);

test(
	'restores only one step back and deletes the older file',
	{ tag: ['@REQ-048', '@REQ-025'] },
	async ({ page }) => {
		const opened = await openWithImage(page);
		const { a, panelPage } = opened;
		const b = await replace(opened);
		const c = await replace(opened);
		// Replacing again dropped A: only the newest previous image is kept.
		expect(await storedFiles(page)).not.toContain(a);
		expect(await storedFiles(page)).toContain(b);

		await activate(page, panelPage.restoreImageButton);

		await expectRestored(opened, b);
		const files = await storedFiles(page);
		expect(files).toContain(b);
		expect(files).not.toContain(a);
		expect(files).not.toContain(c);
	},
);

test(
	'removing the image drops the kept previous image too',
	{ tag: ['@REQ-025', '@REQ-048', '@REQ-017'] },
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
	'restoring removes the crops of the replaced image and keeps the earlier ones',
	{ tag: ['@REQ-049', '@REQ-018', '@REQ-025'] },
	async ({ page }) => {
		const opened = await openWithImage(page);
		const { panelPage } = opened;
		const lines = await dialogueLines(opened);
		await expect(panelPage.dialogueCharacterImage).toHaveCount(lines);
		const cropsFromA = await panelCrops(opened);
		expect(cropsFromA.length).toBeGreaterThan(0);

		await replace(opened);
		const cropsAfterB = await panelCrops(opened);
		const cropsFromB = cropsAfterB.filter((crop) => !cropsFromA.some((a) => a.id === crop.id));
		expect(cropsFromB.length).toBeGreaterThan(0);

		await activate(page, panelPage.restoreImageButton);
		await expect(panelPage.restoreImageButton).toBeHidden();

		await expect
			.poll(async () =>
				(await panelCrops(opened)).map((crop) => crop.id).sort((a, b) => a.localeCompare(b)),
			)
			.toEqual(cropsFromA.map((crop) => crop.id).sort((a, b) => a.localeCompare(b)));
		const files = await storedFiles(page);
		for (const crop of cropsFromB) {
			expect(files).not.toContain(crop.head);
			expect(files).not.toContain(crop.full);
		}
		for (const crop of cropsFromA) {
			expect(files).toContain(crop.head);
			expect(files).toContain(crop.full);
		}
		await expect(panelPage.dialogueCharacterImage).toHaveCount(lines);
	},
);

test(
	'dialogue heads use the crop from the current image after a replace',
	{ tag: ['@REQ-162-1', '@REQ-018'] },
	async ({ page }) => {
		await PanelPage.recordImageFileNames(page);
		const opened = await openWithImage(page);
		const { panelPage } = opened;
		const lines = await dialogueLines(opened);
		await expect(panelPage.dialogueCharacterImage).toHaveCount(lines);
		const cropsFromA = await panelCrops(opened);

		await replace(opened);
		await expect(panelPage.dialogueCharacterImage).toHaveCount(lines);
		const idsFromA = new Set(cropsFromA.map((crop) => crop.id));
		const headsFromB = (await panelCrops(opened))
			.filter((crop) => !idsFromA.has(crop.id))
			.map((crop) => crop.head);
		expect(headsFromB.length).toBeGreaterThan(0);

		const shown = await panelPage.dialogueCharacterImageFileNames();
		for (const name of shown) {
			expect(headsFromB).toContain(name);
		}
	},
);

test(
	'moves focus to "Generate new image" after restoring the previous image',
	{ tag: ['@REQ-176-1', '@REQ-048', '@REQ-037'] },
	async ({ page }) => {
		const opened = await openWithImage(page);
		await replace(opened);

		await activate(page, opened.panelPage.restoreImageButton);

		await expectRestored(opened, opened.a);
		await expect(opened.panelPage.replaceImageButton).toBeFocused();
	},
);

test(
	'moves focus to "Add image" after removing the image, and it can generate one',
	{ tag: ['@REQ-176-2', '@REQ-037'] },
	async ({ page }) => {
		// One variant, so "Remove image" is offered.
		const { panelPage } = await openWithImage(page, 'portrait');

		await activate(page, panelPage.deleteImageButton);
		await confirmDeletion(page);

		await expect(panelPage.newImage).toBeHidden();
		await expect(panelPage.createImageButton).toBeFocused();

		// Enter on the focused button, with no Tab first, proves the focus is real.
		await page.keyboard.press('Enter');
		await expect(panelPage.newImage).toBeVisible();
	},
);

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
