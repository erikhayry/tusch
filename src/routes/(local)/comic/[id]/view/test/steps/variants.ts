import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { confirmDeletion } from '../../../../../../../tests/e2e/confirm';
import { orientationOf } from '../../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { LANDSCAPE_VIEWPORT, PORTRAIT_VIEWPORT } from '../utils/downloadedComic';
import { ViewPage } from '../utils/viewPage';

/** The image once it has loaded: a `<picture>` picks its file after layout. */
async function loaded(page: Page, image: ReturnType<Page['locator']>) {
	await expect(image).toBeVisible();
	await expect
		.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
		.toBeGreaterThan(0);
	return image;
}

Given(
	/^its cover has (a portrait and a landscape variant|only a portrait variant)$/,
	async ({ page, ctx }, cover: string) => {
		const comic = comicFrom(ctx);
		// "I made a comic …" makes a "Portrait and landscape" comic, so its cover has both.
		if (cover.startsWith('only')) {
			await gotoHydrated(page, `/comic/${comic.id}`);
			await activate(
				page,
				page.getByRole('button', { name: m.removeLandscapeCover(), exact: true }),
			);
			await confirmDeletion(page);
			await expect
				.poll(async () => (await storedComic(page, comic.id)).cover?.landscape)
				.toBeUndefined();
		}
		expect((await storedComic(page, comic.id)).cover?.portrait).toBeDefined();
		ctx.comic = await storedComic(page, comic.id);
	},
);

When(
	/^I open the viewer on a (landscape|portrait) screen$/,
	async ({ page, ctx }, screen: string) => {
		await page.setViewportSize(screen === 'landscape' ? LANDSCAPE_VIEWPORT : PORTRAIT_VIEWPORT);
		await new ViewPage(page, comicFrom(ctx).id).goto();
	},
);

Then(
	/^panel 1 shows its (portrait|landscape) image(, from a picture)?$/,
	async ({ page, ctx }, variant: string, picture: string | undefined) => {
		const view = new ViewPage(page, comicFrom(ctx).id);
		const image = await loaded(
			page,
			page.locator('section', { has: view.panelHeading(1) }).getByRole('img'),
		);
		// The panel's <picture> is the one in its own block; the cover can be a <picture> too.
		await expect(page.locator('.picture > picture')).toHaveCount(picture ? 1 : 0);
		await expect.poll(() => orientationOf(image)).toBe(variant);
	},
);

Then(/^the cover shows its (portrait|landscape) image$/, async ({ page, ctx }, variant: string) => {
	const comic = comicFrom(ctx);
	const both = Boolean(comic.cover?.portrait && comic.cover?.landscape);
	// The comic has no panel images, so a <picture> can only be the cover's.
	await expect(page.locator('picture')).toHaveCount(both ? 1 : 0);
	const image = await loaded(page, page.locator('main > .cover img'));
	await expect.poll(() => orientationOf(image)).toBe(variant);
});
