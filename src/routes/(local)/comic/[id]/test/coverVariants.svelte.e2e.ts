import { expect, test, type Locator, type Page } from '@playwright/test';
import { createComic, storedComic } from '../../../../../tests/e2e/createdComic';
import { orientationsOf, variantCaption } from '../../../../../tests/e2e/imageFormat';

/** The comic page's cover images: they share the cover's alt text. */
const coverImages = (page: Page, alt: string): Locator =>
	page.getByRole('img', { name: alt, exact: true });

async function storedCover(page: Page, comicId: string) {
	const { cover } = await storedComic(page, comicId);
	if (!cover) {
		throw new Error('comic has no cover');
	}
	return cover;
}

test(
	'a "Portrait and landscape" comic opens with a portrait and a landscape cover',
	{ tag: '@REQ-416-2' },
	async ({ page }) => {
		const comicId = await createComic(page, undefined, { imageFormat: 'both' });
		const cover = await storedCover(page, comicId);
		expect(cover.portrait).toBeDefined();
		expect(cover.landscape).toBeDefined();

		await expect(coverImages(page, cover.alt)).toHaveCount(2);
		expect(await orientationsOf(coverImages(page, cover.alt))).toEqual(['landscape', 'portrait']);
		await expect(variantCaption(page, 'portrait')).toBeVisible();
		await expect(variantCaption(page, 'landscape')).toBeVisible();
	},
);
