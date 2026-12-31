// The editor on a phone: stacked pages, sheets and a bottom bar (#810).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { activityCard } from '../../activityCard';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { openComic, startImage, stored } from '../../panelImages';
import { panelIds, setPageLayout } from '../../pageLayouts';
import { UPRIGHT } from '../../safeArea';
import { WorkspacePage } from '../pages/workspacePage';
import { canvas, canvasCover, canvasPage, canvasPanel } from '../canvas';
import { listSheet, pickTab } from '../tabs';
import { bottomBar, inBar } from '../toolbar';
import { boxOf, expectAbove, openOnPhone, panelSheet } from '../phone';

// The editor on a phone (#810).

When('I open its comic page on a phone', async ({ page, ctx }) => {
	await openOnPhone(page, ctx);
});

Then(
	'the cover and pages 1 to 3 are stacked, each labelled with its name and layout, and scroll with no sideways scrolling',
	async ({ page }) => {
		const frames = [canvasCover(page), ...[1, 2, 3].map((number) => canvasPage(page, number))];
		const boxes = [];
		for (const frame of frames) {
			boxes.push(await boxOf(frame));
		}
		// One column: each below the last, about as wide as the screen.
		for (const [at, box] of boxes.entries()) {
			expect(box.width).toBeGreaterThan(UPRIGHT.viewport.width * 0.8);
			if (at > 0) {
				expect(box.y).toBeGreaterThanOrEqual(boxes[at - 1]!.y + boxes[at - 1]!.height - 0.5);
			}
		}
		const sizes = await page.evaluate(() => ({
			sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			down: document.documentElement.scrollHeight - document.documentElement.clientHeight,
		}));
		expect(sizes.sideways).toBeLessThanOrEqual(0);
		expect(sizes.down).toBeGreaterThan(0);
	},
);

Then('the bar at the bottom has "Pages", "Cast" and "Add panel"', async ({ page }) => {
	for (const name of [m.pagesTab(), m.inspectorCast(), m.addPanel()]) {
		await expect(inBar(page, name)).toBeVisible();
	}
	const bar = await boxOf(bottomBar(page));
	expect(bar.y + bar.height).toBeCloseTo(UPRIGHT.viewport.height, 0);
});

When('I tap panel 1 on a phone', async ({ page, ctx }) => {
	await openOnPhone(page, ctx);
	await activate(page, canvasPanel(page, 1));
	await expect(panelSheet(page)).toBeVisible();
});

Then(
	'its settings are a sheet along the bottom of the screen, with "Anything to add?" and "Draw" first, and panel 1 still in view above it',
	async ({ page }) => {
		const box = await boxOf(panelSheet(page));
		const bar = await boxOf(bottomBar(page));
		expect(box.width).toBeCloseTo(UPRIGHT.viewport.width, 0);
		// It sits on the bottom bar, which stays in reach.
		expect(box.y + box.height).toBeCloseTo(bar.y, 0);
		// Its first field and the button after it, before the panel's own text.
		const form = panelSheet(page).locator('form').first();
		await expect(form.getByRole('textbox')).toHaveAccessibleName(m.anythingToAdd());
		await expect(form.getByRole('button')).toHaveText(m.draw());
		await expectAbove(canvasPanel(page, 1), box.y);
	},
);

Then('focus is back on panel 1', async ({ page }) => {
	await expect(canvasPanel(page, 1)).toBeFocused();
});

When('I open "Pages", then "Cast", then close them', async ({ page }) => {
	for (const label of [m.pagesTab, m.inspectorCast]) {
		const list = await pickTab(page, label);
		await activate(page, list.getByRole('button', { name: m.close(), exact: true }));
		await expect(listSheet(page, label)).toHaveCount(0);
	}
});

Then("panel 2's sheet is still open", async ({ page }) => {
	await expect(panelSheet(page)).toBeVisible();
	await expect(new WorkspacePage(page).position(2)).toBeVisible();
});

When('I open its comic page on a phone and choose page 3 from "Pages"', async ({ page, ctx }) => {
	await openOnPhone(page, ctx);
	const list = await pickTab(page, m.pagesTab);
	// The page's settings button chooses it (#892).
	await activate(
		page,
		list.getByRole('link', { name: m.pageSettings({ number: 3 }), exact: true }),
	);
});

Then('the sheet closes and page 3 is in view, with focus on its label', async ({ page }) => {
	await expect(listSheet(page, m.pagesTab)).toHaveCount(0);
	const label = canvasPage(page, 3).getByRole('link').first();
	await expect(label).toBeFocused();
	await expect(label).toBeInViewport();
});

When('I open "More" at the top of its comic page on a phone', async ({ page, ctx }) => {
	await openOnPhone(page, ctx);
	const more = page.getByRole('main').getByRole('button', { name: m.more(), exact: true });
	await tabTo(page, more);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('menu')).toBeVisible();
});

Then(
	`it offers the Export menu's ways out, "Your comic stays in this browser until you download or export it." and "Settings"`,
	async ({ page }) => {
		const menu = page.getByRole('menu');
		for (const name of [m.downloadFile(), m.backUpComic(), m.settings()]) {
			await expect(menu.getByRole('menuitem', { name: new RegExp(`^${name}`) })).toBeVisible();
		}
		await expect(menu.getByText(m.downloadPrivacy(), { exact: true })).toBeVisible();
	},
);

When(
	'I start an image for its first panel on a phone and close its sheet while it runs',
	async ({ page, ctx }) => {
		await page.setViewportSize(UPRIGHT.viewport);
		await startImage(page, ctx, { hold: true }, 1);
		await expect(activityCard(page, 'panel', 'running')).toBeVisible();
		await activate(page, panelSheet(page).getByRole('button', { name: m.close(), exact: true }));
		await expect(panelSheet(page)).toHaveCount(0);
	},
);

Then(
	'the status bar with "Cancel generation" shows just above the bottom bar',
	async ({ page }) => {
		const card = activityCard(page, 'panel', 'running');
		await expect(card.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
		const status = await boxOf(card);
		const bar = await boxOf(bottomBar(page));
		expect(status.y + status.height).toBeLessThanOrEqual(bar.y + 0.5);
		expect(status.y + status.height).toBeGreaterThan(bar.y - 40);
	},
);

// REQ-901-1: the narrowest width the app supports (REQ-040), where an empty slot's buttons
// share half a page.
const NARROWEST = { width: 320, height: 640 };

When('I open its comic page on a 320 px wide phone', async ({ page, ctx }) => {
	await page.setViewportSize(NARROWEST);
	await gotoHydrated(page, ctx.comicUrl!);
	await expect(canvas(page)).toBeVisible();
	await expect(canvas(page).getByText(m.emptySlot(), { exact: true }).first()).toBeVisible();
});

Then('nothing on the comic page is wider than the phone', async ({ page }) => {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(overflow).toBeLessThanOrEqual(0);
});

// REQ-1092-1: every layout's empty slots, not only the one with tall cells.
Given('I added an empty page as {string}', async ({ page, ctx }, layout: string) => {
	await openComic(page, ctx);
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	await activate(page, page.getByRole('button', { name: m.addPage(), exact: true }));
	// A comic made with no stored pages gets all of them written by this first change, so the
	// new page is the last one stored.
	await expect.poll(async () => (await stored(page, ctx)).pages?.length ?? 0).toBeGreaterThan(0);
	const added = (await stored(page, ctx)).pages?.length ?? 0;
	await setPageLayout(page, ctx, added, layout);
	ctx.emptyPage = added;
});

When(
	"I open its comic page on a 320 px wide phone and select the page's first empty slot",
	async ({ page, ctx }) => {
		await page.setViewportSize(NARROWEST);
		await gotoHydrated(page, ctx.comicUrl!);
		await expect(canvas(page)).toBeVisible();
		const slot = canvasPage(page, ctx.emptyPage!)
			.getByRole('button', { name: new RegExp(`^${m.selectEmptySlot({ slot: 1 })}$`) })
			.first();
		// No scroll first: the workspace redraws the slot just after load, and Tab brings it into
		// view and finds it again (#1138).
		await activate(page, slot);
		await expect(slot).toHaveAttribute('aria-pressed', 'true');
	},
);

Then(
	'{string} and {string} are fully visible',
	async ({ page, ctx }, select: string, move: string) => {
		const scope = canvasPage(page, ctx.emptyPage!);
		const width = NARROWEST.width;
		for (const [name, label] of [
			[select, m.selectSlot()],
			[move, m.movePanelHere()],
		] as const) {
			expect(name).toBe(label);
			const button = scope.getByRole('button', { name, exact: false }).first();
			await button.scrollIntoViewIfNeeded();
			const box = await boxOf(button);
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
			const slot = button.locator('xpath=ancestor::*[contains(@class,"emptySlot")][1]');
			if ((await slot.count()) > 0) {
				const outer = await boxOf(slot);
				expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
				expect(box.y + box.height).toBeLessThanOrEqual(outer.y + outer.height + 0.5);
			}
		}
	},
);
