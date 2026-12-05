import { expect, test } from '@playwright/test';
import { createComic, storedComic } from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';
import {
	IMAGE_FORMATS,
	imageFormatSelect,
	selectedImageFormat,
	setImageFormat,
} from '../../../../../tests/e2e/imageFormat';

test(
	'a comic with no format saved defaults to "Portrait and landscape"',
	{ tag: '@REQ-103-1' },
	async ({ page }) => {
		const comicId = await createComic(page);
		// Like a comic made before the setting existed, a new one saves no format until one is picked.
		expect((await storedComic(page, comicId)).imageFormat).toBeUndefined();
		await gotoHydrated(page, `/comic/${comicId}`);

		await expect(imageFormatSelect(page)).toBeVisible();
		await expect.poll(() => selectedImageFormat(page)).toBe(IMAGE_FORMATS.both());
	},
);

test(
	'the image format can be changed at any time and survives a reload',
	{ tag: ['@REQ-103-1', '@REQ-022'] },
	async ({ page }) => {
		const comicId = await createComic(page);

		await setImageFormat(page, comicId, 'landscape');
		await page.reload();
		await expect.poll(() => selectedImageFormat(page)).toBe(IMAGE_FORMATS.landscape());

		// Changing it again later works the same.
		await setImageFormat(page, comicId, 'portrait');
		await page.reload();
		await expect.poll(() => selectedImageFormat(page)).toBe(IMAGE_FORMATS.portrait());
	},
);
