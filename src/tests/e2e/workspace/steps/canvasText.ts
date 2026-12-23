// The captions and lines on the canvas follow the panel's size (#984).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { stored } from '../../panelImages';
import { canvas, canvasPanel, openWide, selectOnCanvas } from '../canvas';
import { bottomBar, inBar, pressInBar } from '../toolbar';

/** The comic's own text size, `--comic-text-box`, in px. */
const COMIC_TEXT = 14;
const PHONE = { width: 390, height: 844 };

/** The size a text is set in, and the height of its first line as drawn on the screen. */
const sizeOf = (box: Locator) =>
	box.evaluate((el) => {
		const range = document.createRange();
		range.selectNodeContents(el);
		return {
			set: parseFloat(getComputedStyle(el).fontSize),
			drawn: range.getClientRects()[0]!.height,
		};
	});

/** Panel `number`'s first caption and first line on the canvas, and how wide the panel is. */
async function textOf(page: Page, ctx: Ctx, number: number) {
	const { captions, dialogue } = (await stored(page, ctx)).panels[number - 1]!;
	const panel = canvasPanel(page, number);
	const texts = [captions[0], dialogue[0]?.text].filter((text) => text !== undefined);
	expect(texts.length).toBeGreaterThan(0);
	await expect(panel).toBeVisible();
	const { width } = (await panel.boundingBox())!;
	const sizes = await Promise.all(
		texts.map((text) => sizeOf(panel.getByText(text, { exact: true }).first())),
	);
	return { sizes, share: Math.max(...sizes.map(({ drawn }) => drawn)) / width };
}

/** Within a twentieth of each other: a border doesn't scale, so the shares are never quite even. */
const expectSameShare = (share: number, other: number) => {
	expect(share / other).toBeGreaterThan(0.95);
	expect(share / other).toBeLessThan(1.05);
};

// REQ-984-1

Then(
	"panel 1's captions and lines take up the same share of its width as panel 3's, which is as wide as its page",
	async ({ page, ctx }) => {
		const small = await textOf(page, ctx, 1);
		const wide = await textOf(page, ctx, 3);
		expectSameShare(small.share, wide.share);
		expect(small.sizes[0]!.set).toBeLessThan(wide.sizes[0]!.set * 0.6);
	},
);

Then("panel 3's text is as large as the comic's own text size", async ({ page, ctx }) => {
	for (const { set } of (await textOf(page, ctx, 3)).sizes) {
		expect(set).toBeCloseTo(COMIC_TEXT, 0);
	}
});

// REQ-984-2

Then(
	"panel 1's text keeps its share of the panel's width when I zoom in to 150% and out to 50%",
	async ({ page, ctx }) => {
		const { share } = await textOf(page, ctx, 1);
		for (const [button, presses, percent] of [
			[m.zoomIn(), 2, '150%'],
			[m.zoomOut(), 4, '50%'],
		] as const) {
			for (let press = 0; press < presses; press++) {
				await pressInBar(page, inBar(page, button));
			}
			await expect(bottomBar(page).getByText(percent, { exact: true })).toBeVisible();
			expectSameShare((await textOf(page, ctx, 1)).share, share);
		}
	},
);

// REQ-984-3

const captionSize = new WeakMap<Page, number>();

When("I press panel 1's first caption on the canvas", async ({ page, ctx }) => {
	// Only the selected panel's boxes are buttons, so the first press selects it.
	await selectOnCanvas(page, 1);
	const [text] = (await stored(page, ctx)).panels[0]!.captions;
	const caption = canvas(page).getByRole('button', {
		name: m.editCaptionText({ number: 1, text: text! }),
		exact: true,
	});
	captionSize.set(page, (await sizeOf(caption)).set);
	await activate(page, caption);
});

Then(
	"the field shows its text at the size of the app's other fields, larger than the caption was",
	async ({ page }) => {
		const field = canvas(page).getByRole('textbox', {
			name: m.editCaption({ number: 1 }),
			exact: true,
		});
		await expect(field).toBeFocused();
		await expect(field).toHaveCSS('font-size', '16px');
		expect(captionSize.get(page)).toBeLessThan(COMIC_TEXT);
	},
);

// REQ-984-4

const wideShare = new WeakMap<Page, number>();

When(
	'I open its comic page on a 1280 px wide screen and then on a phone',
	async ({ page, ctx }) => {
		await openWide(page, ctx.comicUrl!);
		wideShare.set(page, (await textOf(page, ctx, 1)).share);
		await page.setViewportSize(PHONE);
		await gotoHydrated(page, ctx.comicUrl!);
		await expect(bottomBar(page)).toBeVisible();
	},
);

Then(
	"panel 1's text takes up the same share of its width on both, and is never larger than the comic's own text size",
	async ({ page, ctx }) => {
		const { share, sizes } = await textOf(page, ctx, 1);
		expectSameShare(share, wideShare.get(page)!);
		for (const { set } of sizes) {
			expect(set).toBeLessThanOrEqual(COMIC_TEXT);
		}
	},
);
