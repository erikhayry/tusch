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
/** The app's fields' text size, `--text-base`, in px. */
const FIELD_TEXT = 14;
const PHONE = { width: 390, height: 844 };

/** The size a text is set in, and its size on the screen at the canvas's zoom. */
const sizeOf = (box: Locator) =>
	box.evaluate((el: HTMLElement) => {
		const set = parseFloat(getComputedStyle(el).fontSize);
		return { set, drawn: (set * el.getBoundingClientRect().width) / el.offsetWidth };
	});

/** Panel `number`'s first caption and first line on the canvas, against its shorter side. */
async function textOf(page: Page, ctx: Ctx, number: number) {
	const { captions, dialogue } = (await stored(page, ctx)).panels[number - 1]!;
	const panel = canvasPanel(page, number);
	const texts = [captions[0], dialogue[0]?.text].filter((text) => text !== undefined);
	expect(texts.length).toBeGreaterThan(0);
	await expect(panel).toBeVisible();
	const { width, height } = (await panel.boundingBox())!;
	const sizes = await Promise.all(
		texts.map((text) => sizeOf(panel.getByText(text, { exact: true }).first())),
	);
	return { sizes, share: Math.max(...sizes.map(({ drawn }) => drawn)) / Math.min(width, height) };
}

/** Within a twentieth of each other: a border doesn't scale, so the shares are never quite even. */
const expectSameShare = (share: number, other: number) => {
	expect(share / other).toBeGreaterThan(0.95);
	expect(share / other).toBeLessThan(1.05);
};

// REQ-984-1

Then(
	"the text on panel 1, half as wide as its page, and on panel 3, as wide as its page, follows each panel's size",
	async ({ page, ctx }) => {
		const small = await textOf(page, ctx, 1);
		const wide = await textOf(page, ctx, 3);
		expectSameShare(small.share, wide.share);
		expect(small.sizes[0]!.set).toBeLessThan(wide.sizes[0]!.set);
		expect(wide.sizes[0]!.set).toBeLessThan(COMIC_TEXT * 0.7);
	},
);

Then("panel 3's captions and lines cover less than half of it", async ({ page, ctx }) => {
	const { captions, dialogue } = (await stored(page, ctx)).panels[2]!;
	const panel = canvasPanel(page, 3);
	const area = async (locator: Locator) => {
		const { width, height } = (await locator.boundingBox())!;
		return width * height;
	};
	const boxes = await Promise.all(
		[...captions, ...dialogue.map(({ text }) => text)].map((text) =>
			area(panel.getByText(text, { exact: true }).first()),
		),
	);
	const covered = boxes.reduce((sum, box) => sum + box, 0);
	expect(covered / (await area(panel))).toBeLessThan(0.5);
});

// REQ-984-2

Then(
	"panel 1's text keeps its share of the panel when I zoom in to 150% and out to 50%",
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
		await expect(field).toHaveCSS('font-size', `${FIELD_TEXT}px`);
		expect(captionSize.get(page)).toBeLessThan(FIELD_TEXT * 0.75);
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
	"panel 1's text takes up the same share of the panel on both, and is never larger than the comic's own text size",
	async ({ page, ctx }) => {
		const { share, sizes } = await textOf(page, ctx, 1);
		expectSameShare(share, wideShare.get(page)!);
		for (const { set } of sizes) {
			expect(set).toBeLessThanOrEqual(COMIC_TEXT);
		}
	},
);
