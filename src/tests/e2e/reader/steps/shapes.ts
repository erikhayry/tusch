// The shapes of the Reader's cover and panels, and which variant of a picture they show
// (REQ-283-4, REQ-417, REQ-459, REQ-103-5, REQ-280-2).
import { expect, type Locator, type Page } from '@playwright/test';
import { Then, type Ctx } from '../../bdd';
import { boxOf, type Box } from '../pages/readerPage';
import { comicIn, readerOf } from '../reading';

/** A phone screen's 9:16, and a picture's share of the screen's height (REQ-417). */
const PHONE_RATIO = 9 / 16;
const PICTURE_SHARE = 0.9;

// Shapes (REQ-283-4, REQ-417, REQ-459)

async function expectPhoneShapedAndCentred(page: Page, box: Box) {
	const viewport = page.viewportSize();
	const main = await boxOf(page.getByRole('main'));
	expect(box.height).toBeCloseTo((viewport?.height ?? 0) * PICTURE_SHARE, -1);
	expect(box.width / box.height).toBeCloseTo(PHONE_RATIO, 1);
	expect(box.x + box.width / 2).toBeCloseTo(main.x + main.width / 2, -1);
}

async function expectFullWidthAndNearlyScreenTall(page: Page, box: Box) {
	const main = await boxOf(page.getByRole('main'));
	const height = page.viewportSize()?.height ?? 0;
	expect(box.width).toBeGreaterThanOrEqual(main.width * 0.9);
	expect(box.height).toBeGreaterThan(height * 0.8);
	expect(box.height).toBeLessThan(height);
}

/** The first panel's picture box: its image, or its empty frame when it has none. */
const firstPanelBox = (page: Page, ctx: Ctx) => boxOf(readerOf(page, ctx).panelFrame(1));

Then(
	/^the first panel(?:'s empty frame)? is phone-shaped, nearly as tall as the screen and centred$/,
	async ({ page, ctx }) => {
		await expectPhoneShapedAndCentred(page, await firstPanelBox(page, ctx));
	},
);

Then(
	'the first panel is as wide as the reader and nearly as tall as the screen',
	async ({ page, ctx }) => {
		await expectFullWidthAndNearlyScreenTall(page, await firstPanelBox(page, ctx));
	},
);

Then(
	/^the cover(?:'s empty frame)? is phone-shaped, nearly as tall as the screen and centred$/,
	async ({ page, ctx }) => {
		await expectPhoneShapedAndCentred(page, await boxOf(readerOf(page, ctx).cover));
	},
);

Then(
	/^the cover(?:'s empty frame)? is as wide as the reader and nearly as tall as the screen$/,
	async ({ page, ctx }) => {
		await expectFullWidthAndNearlyScreenTall(page, await boxOf(readerOf(page, ctx).cover));
	},
);

Then('the top of the first panel is below it', async ({ page, ctx }) => {
	const reader = readerOf(page, ctx);
	const cover = await boxOf(reader.cover);
	const first = await boxOf(reader.panelSection(1));
	expect(first.y).toBeGreaterThanOrEqual(cover.y + cover.height);
	expect(first.y).toBeLessThan(cover.y + cover.height + 100);
});

Then('the top of the next panel shows below it', async ({ page, ctx }) => {
	const reader = readerOf(page, ctx);
	const first = await firstPanelBox(page, ctx);
	const next = await boxOf(reader.panelSection(2));
	expect(next.y).toBeGreaterThan(first.y + first.height);
	// With the first panel at the top of the screen, the next one starts on that screen.
	expect(next.y).toBeLessThan(first.y + (page.viewportSize()?.height ?? 0));
});

// Variants (REQ-103-5, REQ-280-2)

/** Whether an image's file is landscape, once it has loaded. */
const orientationOf = (image: Locator) =>
	image.evaluate((element) => {
		const { naturalWidth, naturalHeight } = element as HTMLImageElement;
		return naturalWidth === 0 ? null : naturalWidth > naturalHeight ? 'landscape' : 'portrait';
	});

const inPicture = (image: Locator) =>
	image.evaluate((element) => element.parentElement?.tagName === 'PICTURE');

Then(
	/^panel 1 shows its (portrait|landscape) image(, from a picture)?$/,
	async ({ page, ctx }, variant: string, picture: string | undefined) => {
		const image = readerOf(page, ctx).panelImage(1);
		await expect(image).toBeVisible();
		await expect.poll(() => orientationOf(image)).toBe(variant);
		// An optional group that didn't match comes as undefined or ''.
		expect(await inPicture(image)).toBe(Boolean(picture));
	},
);

Then(/^the cover shows its (portrait|landscape) image$/, async ({ page, ctx }, variant: string) => {
	const cover = comicIn(ctx).cover;
	const image = readerOf(page, ctx).coverImage;
	await expect(image).toBeVisible();
	await expect.poll(() => orientationOf(image)).toBe(variant);
	expect(await inPicture(image)).toBe(
		cover?.portrait !== undefined && cover.landscape !== undefined,
	);
});
