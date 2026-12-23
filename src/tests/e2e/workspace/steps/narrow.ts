// The Redraw box's sheet on a phone (#802), and what sticks below its header (REQ-539).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { activate } from '../../keyboard';
import { openComic } from '../../panelImages';
import { UPRIGHT } from '../../safeArea';
import { WorkspacePage } from '../pages/workspacePage';
import { canvasPanel } from '../canvas';
import { FOUND, boxOf, expectAbove, openPanelOnPhone, panelSheet, sheet } from '../phone';

When('I open its second panel on a phone', async ({ page, ctx }) => {
	await openPanelOnPhone(page, ctx, 2);
});

/** Opens panel 1 on a phone and waits until it is in view, as a user sees it before Draw (#810). */
async function openFirstPanelInView(page: Page, ctx: Ctx) {
	const workspace = await openPanelOnPhone(page, ctx, 1);
	await expectAbove(canvasPanel(page, 1), UPRIGHT.viewport.height / 2);
	return workspace;
}

async function openDraw(page: Page, workspace: WorkspacePage) {
	await activate(page, workspace.generate);
	await expect(sheet(page)).toBeVisible();
}

When('I open Draw on its first panel on a phone', async ({ page, ctx }) => {
	await openDraw(page, await openFirstPanelInView(page, ctx));
});

/** How far down the page was when Draw was pressed (#947). */
const scrolledAt = new WeakMap<Page, number>();
const scrolled = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

When('I open its first panel on a phone and it is in view', async ({ page, ctx }) => {
	await openFirstPanelInView(page, ctx);
});

When('I open Draw on it', async ({ page }) => {
	scrolledAt.set(page, await scrolled(page));
	await openDraw(page, new WorkspacePage(page));
});

Then('the page has not moved', async ({ page }) => {
	const before = scrolledAt.get(page);
	expect(await scrolled(page)).toBe(before);
	// And not once the box has settled either, with focus in its field.
	await expect(new WorkspacePage(page).instructions).toBeFocused();
	expect(await scrolled(page)).toBe(before);
});

Then("panel 1's picture is above the sheet", async ({ page }) => {
	await expectAbove(canvasPanel(page, 1), (await boxOf(sheet(page))).y);
});

Then('it is a sheet along the bottom of the screen, below the image', async ({ page }) => {
	const box = await boxOf(sheet(page));
	const { width, height } = UPRIGHT.viewport;
	expect(box.x).toBeCloseTo(0, 0);
	expect(box.width).toBeCloseTo(width, 0);
	expect(box.y + box.height).toBeCloseTo(height, 0);
	// Panel 1's picture stays in view above it, on the comic's page (#810).
	await expectAbove(canvasPanel(page, 1), box.y);
});

When('I close the sheet', async ({ page }) => {
	// The Redraw box when it is open over the panel's sheet, else the panel's sheet (#810).
	const target = (await sheet(page).isVisible()) ? sheet(page) : panelSheet(page);
	await activate(page, target.getByRole('button', { name: m.close(), exact: true }));
	await expect(target).toHaveCount(0);
});

Then('focus is back on the button that opened it', async ({ page }) => {
	await expect(new WorkspacePage(page).generate).toBeFocused();
});

// What sticks below the header (REQ-539-3, REQ-539-4).

/**
 * Scrolls to the bottom, again on every try: right after the viewport changes, layout may not
 * have settled, and a single scroll then leaves the page at the top (#729).
 */
async function scrollToBottom(page: Page) {
	await expect(async () => {
		const scrolled = await page.evaluate(() => {
			window.scrollTo(0, document.documentElement.scrollHeight);
			return window.scrollY;
		});
		expect(scrolled).toBeGreaterThan(0);
	}).toPass();
}

When(
	"I open the comic's page on a phone, scroll to the bottom and tab back up through it",
	async ({ page, ctx }) => {
		await page.setViewportSize(UPRIGHT.viewport);
		await openComic(page, ctx);
		await scrollToBottom(page);
		const found: string[] = [];
		for (let presses = 0; presses < 60; presses++) {
			await page.keyboard.press('Shift+Tab');
			const hidden = await page.evaluate(() => {
				const el = document.activeElement;
				// The title bar: the sticky box the comic's title is in (#794).
				let header: HTMLElement | null = document.querySelector('h1');
				while (header && getComputedStyle(header).position !== 'sticky') {
					header = header.parentElement;
				}
				if (!el || !header || header.contains(el) || el === document.body) {
					return null;
				}
				const box = el.getBoundingClientRect();
				const under = header.getBoundingClientRect().bottom;
				// The bottom bar: a toolbar fixed to the foot of the screen (#810).
				const bar = document.querySelector('[role="toolbar"]');
				if (bar?.contains(el)) {
					return '';
				}
				const above = bar ? bar.getBoundingClientRect().top : window.innerHeight;
				const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 1);
				const covered = hit !== null && !el.contains(hit) && !hit.contains(el);
				return box.top < under - 0.5 || box.bottom > above + 0.5 || covered
					? `${el.tagName} "${el.textContent?.trim().slice(0, 30)}"`
					: '';
			});
			if (hidden === null) {
				break;
			}
			if (hidden !== '') {
				found.push(hidden);
			}
		}
		FOUND.set(page, found);
	},
);

Then(
	'every control I reach is fully visible between the title bar and the bottom bar',
	async ({ page }) => {
		expect(FOUND.get(page)).toEqual([]);
	},
);
