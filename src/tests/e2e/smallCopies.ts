// What a scenario sees of the blurred small copies (#902). A copy is an `img` with
// `data-small` that StoredImage draws until the full image has loaded; the full image has none.
import { expect, type Locator, type Page } from '@playwright/test';
import { allStoredFiles, isSmallCopy, smallCopyOf } from './storage';

/** The blurred copies inside `scope`. */
export const smallCopies = (scope: Locator) => scope.locator('img[data-small]');

/** The full images inside `scope`. */
export const fullImages = (scope: Locator) => scope.locator('img:not([data-small])');

/** Every image has loaded in full: a file's bytes drawn, with no copy standing in for it. */
export async function expectFullyLoaded(scope: Locator) {
	await expect(smallCopies(scope)).toHaveCount(0);
	const images = fullImages(scope);
	await expect(images.first()).toBeVisible();
	await expect
		.poll(() =>
			images.evaluateAll((all) =>
				all.every(
					(img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
				),
			),
		)
		.toBe(true);
}

/** Every given file has a small copy beside it, and no copy is left without its image. */
export async function expectSmallCopiesBeside(page: Page, files: ReadonlyArray<string>) {
	expect(files.length).toBeGreaterThan(0);
	await expect
		.poll(async () => {
			const stored = await allStoredFiles(page);
			return files.filter((file) => !stored.includes(smallCopyOf(file)));
		})
		.toEqual([]);
	const stored = await allStoredFiles(page);
	for (const copy of stored.filter(isSmallCopy)) {
		expect(stored, `${copy} has no image`).toContain(copy.replace(/\.small\.webp$/, '.webp'));
	}
}
