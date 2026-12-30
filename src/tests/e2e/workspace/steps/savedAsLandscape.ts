// A comic an earlier version saved as "Landscape only", which the app no longer offers (#895,
// #898): the browser stores it, and it opens as Pages (REQ-1083-1, REQ-595-2, REQ-595-3).
import { expect, type Page } from '@playwright/test';
import { Given, Then, type Ctx } from '../../bdd';
import { ARTICLE, createComic } from '../../createdComic';
import { formatNamed, makeImage, openComic, stored } from '../../panelImages';
import { Pages, setPageLayout } from '../../pageLayouts';

/** Makes a comic to be stored in a format the app no longer offers, as an earlier version did. */
async function madeToStore(page: Page, ctx: Ctx, format?: 'both') {
	ctx.comicUrl = await createComic(page, { source: ARTICLE, ...(format ? { format } : {}) });
	return openComic(page, ctx);
}

Given(
	'my browser stores a comic saved as {string}, with an image for panel 1',
	async ({ page, ctx }, name: string) => {
		const workspace = await madeToStore(page, ctx);
		await workspace.setImageFormat(formatNamed(name));
		await makeImage(page, ctx);
	},
);

Given(
	/^my browser stores a comic saved as "([^"]*)", whose page (\d+) has the layout "([^"]*)"$/,
	async ({ page, ctx }, name: string, number: string, layout: string) => {
		const workspace = await madeToStore(page, ctx, 'both');
		await setPageLayout(page, ctx, Number(number), layout);
		await workspace.setImageFormat(formatNamed(name));
	},
);

Then('panel 1 shows its landscape image on its page', async ({ page, ctx }) => {
	const [first] = (await stored(page, ctx)).panels;
	const picture = new Pages(page).thumbOf(first?.id ?? '').locator('img:not([data-small])');
	await expect
		.poll(() =>
			picture.first().evaluate((img: HTMLImageElement) => img.naturalWidth > img.naturalHeight),
		)
		.toBe(true);
});
