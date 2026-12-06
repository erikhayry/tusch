import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../tests/e2e/bdd';
import { createComic, IMAGE_FORMATS, storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { imageFormatSelect, selectedImageFormat } from '../../../../../../tests/e2e/imageFormat';
import { CreatePage } from '../utils/createPage';

/** The format a scenario names, by the label the user reads. */
function formatNamed(label: string) {
	const found = Object.entries(IMAGE_FORMATS).find(([, text]) => text() === label);
	if (!found) {
		throw new Error(`No image format is called "${label}"`);
	}
	return found[0] as keyof typeof IMAGE_FORMATS;
}

When('I open the "Create New Comic" page', async ({ page }) => {
	await new CreatePage(page).goto();
});

When(
	'I make a comic from the article {string} without changing the image format',
	async ({ page, ctx }, url: string) => {
		ctx.comic = await storedComic(page, await createComic(page, url));
	},
);

When(
	'I make a comic from the article {string} with the image format {string}',
	async ({ page, ctx }, url: string, label: string) => {
		const imageFormat = formatNamed(label);
		ctx.comic = await storedComic(page, await createComic(page, url, { imageFormat }));
	},
);

Then(
	'it has an "Image format" choice with "Portrait and landscape", "Portrait only" and "Landscape only"',
	async ({ page }) => {
		const options = imageFormatSelect(page).getByRole('option');
		await expect(options).toHaveText([
			m.imageFormatBoth(),
			m.imageFormatPortrait(),
			m.imageFormatLandscape(),
		]);
	},
);

Then('{string} is chosen', async ({ page }, label: string) => {
	await expect.poll(() => selectedImageFormat(page)).toBe(label);
});

Then(
	'its "Comic settings" show the image format {string}',
	async ({ page, ctx }, label: string) => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		const settings = page.getByRole('heading', { name: m.comicSettings() });
		await expect(settings).toBeVisible();
		await expect.poll(() => selectedImageFormat(page)).toBe(label);
	},
);

const COVERS = {
	'a portrait image and no landscape image': { portrait: true, landscape: false },
	'a portrait and a landscape image': { portrait: true, landscape: true },
	'a landscape image and no portrait one': { portrait: false, landscape: true },
};

for (const [description, expected] of Object.entries(COVERS)) {
	Then(`its cover has ${description}`, async ({ page, ctx }) => {
		const { cover } = await storedComic(page, comicFrom(ctx).id);
		expect(cover, 'the comic has a cover').toBeDefined();
		expect(cover?.portrait !== undefined).toBe(expected.portrait);
		expect(cover?.landscape !== undefined).toBe(expected.landscape);
	});
}
