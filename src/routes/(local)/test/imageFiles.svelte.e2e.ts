import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { deleteCover } from '../../../tests/e2e/cover';
import {
	ARTICLE_URL,
	createComic,
	createComicWithoutImages,
} from '../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../tests/e2e/gotoHydrated';
import { comicWithImage, MOCK_IMAGE_ALT } from '../../../tests/e2e/imageFormat';
import { activate } from '../../../tests/e2e/keyboard';
import { panelImageSrc, storedFiles } from '../../../tests/e2e/storage';

/** The first image on the page with the mock's alt text: the panel image. */
const panelImage = (page: Page) => page.getByRole('img', { name: MOCK_IMAGE_ALT }).first();

/**
 * A made comic whose first panel has a portrait-only image, with that image's file
 * removed (as if the browser had cleared it) and the page reloaded.
 */
async function openWithMissingImage(page: Page) {
	const { comicId, panelId } = await comicWithImage(page, 'portrait');
	const src = await panelImageSrc(page, comicId, panelId);
	await page.evaluate(async (name) => {
		const root = await navigator.storage.getDirectory();
		await root.removeEntry(name ?? '');
	}, src);
	await page.reload();
}

test.describe('image files', { tag: '@REQ-025' }, () => {
	test('replacing a panel image keeps the old file until it is replaced again', async ({
		page,
	}) => {
		const { comicId, panelId } = await comicWithImage(page, 'both');
		const current = () => panelImageSrc(page, comicId, panelId);
		const first = await current();
		expect(await storedFiles(page)).toContain(first);

		await activate(page, page.getByRole('button', { name: m.generateNewImage() }));
		await expect.poll(current).not.toBe(first);
		const second = await current();

		// The previous image is kept so it can be restored.
		expect(await storedFiles(page)).toContain(first);

		await activate(page, page.getByRole('button', { name: m.generateNewImage() }));
		await expect.poll(current).not.toBe(second);

		const files = await storedFiles(page);
		expect(files).not.toContain(first);
		expect(files).toContain(second);
		expect(files).toContain(await current());
	});

	test('deleting a cover removes its file', async ({ page }) => {
		await createComic(page, ARTICLE_URL, { imageFormat: 'both' });
		// A "Portrait and landscape" cover has both variants, one file each, and there is nothing else yet.
		await expect.poll(async () => (await storedFiles(page)).length).toBe(2);

		await deleteCover(page);

		await expect.poll(() => storedFiles(page)).toEqual([]);
	});

	test('a generation that fails part-way leaves no metadata or files', async ({ page }) => {
		const { id: comicId, panels } = await createComicWithoutImages(page);
		const panelId = panels[0].id;
		await gotoHydrated(page, `/comic/${comicId}/${panelId}`);
		const before = await storedFiles(page);
		// Fail the second OPFS write of the generation, after its first image file.
		await page.evaluate(() => {
			let writes = 0;
			const original = FileSystemFileHandle.prototype.createWritable;
			FileSystemFileHandle.prototype.createWritable = function (...args) {
				writes += 1;
				if (writes === 2) {
					return Promise.reject(new Error('Simulated disk failure'));
				}
				return original.apply(this, args);
			};
		});

		await activate(page, page.getByRole('button', { name: m.addImage() }));

		await expect(page.getByTestId('error-test-id')).toContainText('Simulated disk failure');
		expect(await panelImageSrc(page, comicId, panelId)).toBeUndefined();
		await expect.poll(() => storedFiles(page)).toEqual(before);
	});
});

test.describe('missing images', { tag: '@REQ-036' }, () => {
	test('a stored image whose file is gone shows the placeholder', async ({ page }) => {
		await openWithMissingImage(page);

		await expect(panelImage(page)).toHaveAttribute('src', '/missing-image.svg');
	});

	test('the placeholder has a dark version in the dark colour scheme', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await openWithMissingImage(page);

		const placeholder = panelImage(page);
		await expect(placeholder).toHaveAttribute('src', '/missing-image.svg');
		await expect(placeholder).toHaveJSProperty('complete', true);
		const light = await placeholder.screenshot();

		await page.emulateMedia({ colorScheme: 'dark' });
		await expect
			.poll(async () => (await placeholder.screenshot()).equals(light), { timeout: 5000 })
			.toBe(false);
	});
});
