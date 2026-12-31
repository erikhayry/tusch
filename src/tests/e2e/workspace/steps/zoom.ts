// Moving and zooming the canvas (#797).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { stored } from '../../panelImages';
import { canvas, canvasPage, canvasPanel } from '../canvas';
import { bottomBar, inBar, pressInBar } from '../toolbar';

/** The percentage button, which says the zoom and fits the comic to the window. */
const zoomValue = (page: Page) =>
	bottomBar(page).getByRole('button', { name: m.zoomFit({ percent: '' }).replace(/\s*$/, '') });

/** A point on the canvas's own space, away from every page, cover and link. */
async function emptyPoint(page: Page) {
	const point = await canvas(page).evaluate((box) => {
		const { left, top, right, bottom } = box.getBoundingClientRect();
		for (let y = bottom - 8; y > top; y -= 16) {
			for (let x = right - 8; x > left; x -= 16) {
				const hit = document.elementFromPoint(x, y);
				if (
					hit !== null &&
					box.contains(hit) &&
					hit.closest('a, button, li, [role="group"] [role="group"]') === null
				) {
					return { x, y };
				}
			}
		}
		return null;
	});
	expect(point, 'the canvas has empty space').not.toBeNull();
	return point!;
}

// REQ-797-1: a pointer drag, as the storyboard's panel drag is (docs/rules/testing.md).

When(
	'I open its comic page on a 1280 px wide screen and drag the empty canvas to the left',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await gotoHydrated(page, ctx.comicUrl!);
		await expect(canvas(page)).toBeVisible();
		ctx.panelsAsMade = (await stored(page, ctx)).panels.map(({ id }) => id);
		const first = (await canvasPage(page, 1).boundingBox())!;
		ctx.canvasBefore = { x: first.x, width: first.width };
		const { x, y } = await emptyPoint(page);
		await page.mouse.move(x, y);
		await page.mouse.down();
		for (let step = 1; step <= 10; step++) {
			await page.mouse.move(x - step * 20, y);
		}
		await page.mouse.up();
	},
);

Then(
	"the pages move left with it, the page itself doesn't scroll, and no panel is selected or moved",
	async ({ page, ctx }) => {
		const moved = (await canvasPage(page, 1).boundingBox())!.x;
		expect(ctx.canvasBefore!.x - moved).toBeGreaterThan(150);
		expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
		await expect(page).toHaveURL(new URL(ctx.comicUrl!, page.url()).href);
		expect((await stored(page, ctx)).panels.map(({ id }) => id)).toEqual(ctx.panelsAsMade);
	},
);

// REQ-797-2

Then(/^(?:the bottom bar|it) shows "(\d+%)"$/, async ({ page, ctx }, percent: string) => {
	await expect(zoomValue(page)).toHaveText(percent);
	await expect(zoomValue(page)).toHaveAccessibleName(m.zoomFit({ percent }));
	const first = (await canvasPage(page, 1).boundingBox())!;
	ctx.canvasBefore = { x: first.x, width: first.width };
});

Then('the pages are drawn larger and it shows {string}', async ({ page, ctx }, percent: string) => {
	await expect(zoomValue(page)).toHaveText(percent);
	const width = (await canvasPage(page, 1).boundingBox())!.width;
	expect(width / ctx.canvasBefore!.width).toBeCloseTo(1.25, 1);
});

When(/^I press "([^"]+)" (twice|three times)$/, async ({ page }, name: string, times: string) => {
	for (let press = 0; press < (times === 'twice' ? 2 : 3); press++) {
		await pressInBar(page, inBar(page, name));
	}
});

// REQ-797-3

When('I zoom in and press the percentage in the bottom bar', async ({ page }) => {
	await expect(canvas(page)).toBeVisible();
	await pressInBar(page, inBar(page, m.zoomIn()));
	await expect(zoomValue(page)).toHaveText('125%');
	await pressInBar(page, zoomValue(page));
	await expect(zoomValue(page)).not.toHaveText('125%');
});

Then('every page fits inside the window between the side panels', async ({ page }) => {
	const view = (await canvas(page).boundingBox())!;
	const pages = canvas(page).getByRole('group');
	for (const frame of await pages.all()) {
		const box = (await frame.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(view.x);
		expect(box.y).toBeGreaterThanOrEqual(view.y);
		expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width);
		expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height);
	}
	// Inside the window, between the side panels.
	const left = (await page.getByRole('tablist', { name: m.workspaceTabs() }).boundingBox())!;
	const right = (await page.getByRole('region', { name: m.inspector() }).boundingBox())!;
	expect(view.x).toBeGreaterThan(left.x + left.width);
	expect(view.x + view.width).toBeLessThan(right.x);
	expect(view.y + view.height).toBeLessThanOrEqual(page.viewportSize()!.height);
});

// REQ-797-4

Then('panel {int} is still in view and selected', async ({ page }, number: number) => {
	await expect(canvasPanel(page, number)).toHaveAttribute('aria-current', 'true');
	await expect(canvasPanel(page, number)).toBeInViewport({ ratio: 1 });
});

// REQ-797-5: the shared step asks for reduced motion; choosing the panel recorded the canvas's
// offset every frame.

Then('the canvas jumps to it with no animation', async ({ page }) => {
	await expect(canvasPanel(page, 16)).toBeInViewport();
	// Frames recorded long enough for a glide to have run.
	await expect
		.poll(() =>
			page.evaluate(() => (window as unknown as { canvasOffsets: string[] }).canvasOffsets.length),
		)
		.toBeGreaterThanOrEqual(60);
	const offsets = await page.evaluate(
		() => (window as unknown as { canvasOffsets: string[] }).canvasOffsets,
	);
	// The longest run of frames in which the canvas kept moving: a jump moves in one.
	let run = 0;
	let longest = 0;
	for (let at = 1; at < offsets.length; at++) {
		run = offsets[at] === offsets[at - 1] ? 0 : run + 1;
		longest = Math.max(longest, run);
	}
	expect(offsets.length).toBeGreaterThan(1);
	expect(longest).toBeLessThanOrEqual(1);
});

// REQ-1095: the zoom is a choice of the wide layout only.

const PHONE = { width: 600, height: 800 };

/** Presses Zoom in or Zoom out until the bottom bar says `percent`. */
When(
	'I zoom the canvas to {int}% on a 1280 px wide screen',
	async ({ page, ctx }, percent: number) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await gotoHydrated(page, ctx.comicUrl!);
		await expect(canvas(page)).toBeVisible();
		const presses = Math.abs(percent - 100) / 25;
		for (let press = 0; press < presses; press++) {
			await pressInBar(page, inBar(page, percent > 100 ? m.zoomIn() : m.zoomOut()));
		}
		await expect(zoomValue(page)).toHaveText(`${percent}%`);
	},
);

When('I make the window 600 px wide', async ({ page }) => {
	await page.setViewportSize(PHONE);
	await expect(inBar(page, m.zoomIn())).toHaveCount(0);
});

When('I make the window 600 px wide and then 1280 px wide again', async ({ page }) => {
	await page.setViewportSize(PHONE);
	await expect(inBar(page, m.zoomIn())).toHaveCount(0);
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(zoomValue(page)).toBeVisible();
});

Then('the canvas is at {int}%', async ({ page }, percent: number) => {
	await expect(zoomValue(page)).toHaveText(`${percent}%`);
});

/** The size of page 1's label and settings button, in CSS pixels as drawn. */
async function pageControlSizes(page: Page) {
	const label = canvasPage(page, 1).getByText(
		new RegExp(`^${m.pageLabel({ number: 1, layout: '' }).replace(/\s*$/, '')}`),
	);
	const settings = canvasPage(page, 1).getByRole('link', {
		name: m.pageSettings({ number: 1 }),
		exact: true,
	});
	await expect(label).toBeVisible();
	await expect(settings).toBeVisible();
	const [labelBox, settingsBox] = [await label.boundingBox(), await settings.boundingBox()];
	return {
		label: { width: labelBox!.width, height: labelBox!.height },
		settings: { width: settingsBox!.width, height: settingsBox!.height },
	};
}

Then(
	'the page labels and the buttons on the pages have the size they have on a phone',
	async ({ page, ctx }) => {
		// The same comic opened fresh in a 600 px window has never been zoomed.
		const fresh = await page.context().newPage();
		await fresh.setViewportSize(PHONE);
		await gotoHydrated(fresh, ctx.comicUrl!);
		await expect(canvas(fresh)).toBeVisible();
		const expected = await pageControlSizes(fresh);
		await fresh.close();
		await expect
			.poll(async () => pageControlSizes(page), { message: 'drawn at its normal size' })
			.toEqual(expected);
	},
);
