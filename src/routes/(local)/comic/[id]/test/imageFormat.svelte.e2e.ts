import { expect, test } from '@playwright/test';
import { createComic } from '../../../../../tests/e2e/createdComic';
import {
	IMAGE_FORMATS,
	selectedImageFormat,
	setImageFormat,
} from '../../../../../tests/e2e/imageFormat';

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
