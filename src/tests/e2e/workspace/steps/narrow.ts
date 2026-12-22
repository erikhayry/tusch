// The editor on a phone: stacked pages, sheets and a bottom bar (#810), the Redraw box's sheet
// (#802), and what must stay clear of the bars, the notch and the home bar on it (REQ-479-7,
// REQ-479-8, REQ-603-1).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activityCard } from '../../activityCard';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { openComic, startImage } from '../../panelImages';
import { ON_ITS_SIDE, setSafeArea, UPRIGHT } from '../../safeArea';
import { VIEWS } from '../../views';
import { WorkspacePage } from '../pages/workspacePage';
import { canvas, canvasCover, canvasPage, canvasPanel } from '../canvas';
import { focusWithin, listSheet, pickTab } from '../tabs';
import { bottomBar, inBar } from '../toolbar';

/** What a When step found, for its Then step: kept per page, as scenarios run in parallel. */
const FOUND = new WeakMap<Page, string[]>();
/** The pages whose background didn't fill the screen (REQ-479-6). */
const UNFILLED = new WeakMap<Page, string[]>();

/** The Redraw box, a sheet at the bottom on a phone (#802). */
const sheet = (page: Page) => new WorkspacePage(page).box;
/** A phone's sheet of the selected panel or page, in the inspector region (#810). */
const panelSheet = (page: Page) => new WorkspacePage(page).inspector.getByRole('dialog');

/** `locator` starts on screen above `y`, once the page has glided there. */
async function expectAbove(locator: Locator, y: number) {
	await expect(async () => {
		const box = await boxOf(locator);
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(box.y).toBeLessThan(y);
	}).toPass();
}

/** Opens the comic on a phone, at its canvas of stacked pages. */
async function openOnPhone(page: Page, ctx: Ctx) {
	await page.setViewportSize(UPRIGHT.viewport);
	await gotoHydrated(page, ctx.comicUrl!);
	await expect(canvas(page)).toBeVisible();
	await expect(bottomBar(page)).toBeVisible();
}

/** Opens panel `number` on a phone from the Pages list, which opens its sheet. */
async function openPanelOnPhone(page: Page, ctx: Ctx, number: number) {
	await page.setViewportSize(UPRIGHT.viewport);
	await gotoHydrated(page, ctx.comicUrl!);
	const workspace = new WorkspacePage(page);
	await workspace.openPanel(number);
	// A person presses the next key once the panel's sheet has focus. Sooner, focus is still on
	// the page: Tab then starts at its top and walks the comic, which scrolls it away (#947).
	await focusWithin(panelSheet(page));
	return workspace;
}

/** Where `locator`'s box is on the screen. */
const boxOf = async (locator: Locator) => {
	const box = await locator.boundingBox();
	expect(box).not.toBeNull();
	return box!;
};

type Insets = { top?: number; right?: number; bottom?: number; left?: number };

/**
 * The controls in `scope` that are on screen but reach into the notch, the home bar or a
 * rounded corner. With `whole`, `scope`'s own box must stay clear too (a dialog); a sheet's
 * background may not.
 */
async function outsideSafeArea(scope: Locator, insets: Insets, whole = false) {
	return scope.evaluate(
		(root, [{ top = 0, right = 0, bottom = 0, left = 0 }, all]) => {
			const limit = window.innerHeight - bottom;
			const controls = [...root.querySelectorAll('button, a, input, textarea, [role="switch"]')];
			return (all ? [root, ...controls] : controls)
				.filter((el) => {
					const box = el.getBoundingClientRect();
					const onScreen = box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
					// A control that scrolls under a bar is hidden by it, not by the notch or home bar.
					const lowest = Math.min(box.bottom, window.innerHeight) - 1;
					const hit = document.elementFromPoint(box.left + box.width / 2, lowest);
					const shown = el === root || (hit !== null && el.contains(hit));
					return (
						onScreen &&
						shown &&
						// An edge with no inset is the screen's: a control may scroll or overflow past it.
						((top > 0 && box.top < top - 0.5) ||
							(bottom > 0 && box.bottom > limit + 0.5) ||
							(left > 0 && box.left < left - 0.5) ||
							(right > 0 && box.right > window.innerWidth - right + 0.5))
					);
				})
				.map((el) => {
					const { left, top, right, bottom } = el.getBoundingClientRect();
					const at = [left, top, right, bottom].map(Math.round).join(',');
					return `${el.tagName} "${el.textContent?.trim().slice(0, 30)}" at ${at}`;
				});
		},
		[insets, whole] as const,
	);
}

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

// The notch and the home bar (REQ-479-7, REQ-479-8, REQ-603-1).

Given(
	/^I installed Tusch on a phone with a (?:home bar|notch and a home bar)$/,
	async ({ page }) => {
		await setSafeArea(page, UPRIGHT);
	},
);

When('I open a panel of a comic I made and the composer', async ({ page, ctx }) => {
	ctx.comicUrl = await createComic(page);
	const found: string[] = [];
	for (const open of [
		() => openPanelOnPhone(page, ctx, 1),
		() => gotoHydrated(page, VIEWS.composer),
	]) {
		await open();
		await scrollToEnd(page);
		found.push(
			...(await outsideSafeArea(page.getByRole('main'), { bottom: UPRIGHT.insets.bottom })),
		);
	}
	FOUND.set(page, found);
});

Then('every control at the bottom of the screen stays clear of the home bar', async ({ page }) => {
	expect(FOUND.get(page)).toEqual([]);
});

/** Scrolls to the page's end and waits until it is there. It scrolls again on every poll, since
 * the page can grow after a scroll (images loading late) and then the end has moved. */
async function scrollToEnd(page: Page) {
	await expect
		.poll(() =>
			page.evaluate(() => {
				window.scrollTo(0, document.documentElement.scrollHeight);
				return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
			}),
		)
		.toBe(true);
}

/** Pages whose background doesn't reach the screen's edges, behind the notch and corners. */
const unfilled = (page: Page) =>
	page.evaluate(() => {
		const root = document.documentElement;
		const painted = [root, document.body].some(
			(el) => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)',
		);
		return painted && root.getBoundingClientRect().width >= window.innerWidth
			? []
			: [location.pathname];
	});

When(
	'I open my library, a comic, a panel and the reader, upright and on its side',
	async ({ page, ctx }) => {
		ctx.comicUrl = await createComic(page);
		const comic = new URL(ctx.comicUrl, page.url()).pathname;
		const found: string[] = [];
		const filled: string[] = [];
		for (const phone of [UPRIGHT, ON_ITS_SIDE]) {
			await setSafeArea(page, phone);
			for (const open of [
				() => gotoHydrated(page, VIEWS.library),
				() => gotoHydrated(page, comic),
				async () => {
					await gotoHydrated(page, comic);
					await new WorkspacePage(page).openPanel(1);
				},
				() => gotoHydrated(page, `${comic}/read`),
			]) {
				await open();
				// At the top the header and the page's first controls; at the end its last ones.
				const where = `${new URL(page.url()).pathname} ${phone.viewport.width} px wide:`;
				const clear = async (insets: Insets) =>
					(await outsideSafeArea(page.locator('body'), insets)).map((el) => `${where} ${el}`);
				// At the top, the notch and the sides: what's below the fold scrolls up past the
				// home bar. At the end, the home bar and the sides: what's above scrolled under the
				// status bar, as on any phone.
				found.push(...(await clear({ ...phone.insets, bottom: 0 })));
				await scrollToEnd(page);
				found.push(...(await clear({ ...phone.insets, top: 0 })));
				filled.push(...(await unfilled(page)));
			}
		}
		FOUND.set(page, found);
		UNFILLED.set(page, filled);
	},
);

Then(
	"the header, the page and the reader's controls stay clear of the notch and the rounded corners",
	async ({ page }) => {
		expect(FOUND.get(page)).toEqual([]);
	},
);

Then('the page background still fills the screen behind them', async ({ page }) => {
	expect(UNFILLED.get(page)).toEqual([]);
});

When(
	'I open the Draw sheet on a panel and the "Delete panel" confirmation',
	async ({ page, ctx }) => {
		ctx.comicUrl = await createComic(page);
		const workspace = await openPanelOnPhone(page, ctx, 1);
		await activate(page, workspace.generate);
		const found = await outsideSafeArea(sheet(page), UPRIGHT.insets);
		await activate(page, sheet(page).getByRole('button', { name: m.close(), exact: true }));
		// Beside the panel's name, at the top of the stage on a phone (#801).
		await activate(page, page.getByRole('button', { name: m.deletePanel(), exact: true }));
		const dialog = page.getByRole('alertdialog');
		await expect(dialog).toBeVisible();
		found.push(...(await outsideSafeArea(dialog, UPRIGHT.insets, true)));
		FOUND.set(page, found);
	},
);

Then('all their content and buttons stay clear of both', async ({ page }) => {
	expect(FOUND.get(page)).toEqual([]);
});

When(
	'I open Draw on its second panel and scroll so content passes under the sheet',
	async ({ page, ctx }) => {
		const workspace = await openPanelOnPhone(page, ctx, 2);
		await activate(page, workspace.generate);
		await expect(sheet(page)).toBeVisible();
		await page.mouse.wheel(0, 400);
	},
);

Then(
	"the sheet's background fills the screen down to its bottom edge, with no page content showing below it",
	async ({ page }) => {
		// Every point of the screen's bottom strip, across its width, belongs to the sheet.
		const strangers = await sheet(page).evaluate((form, homeBar) => {
			const found: string[] = [];
			for (let y = window.innerHeight - 1; y > window.innerHeight - homeBar; y -= 6) {
				for (let x = 1; x < window.innerWidth; x += 30) {
					const hit = document.elementFromPoint(x, y);
					if (!hit || !form.contains(hit)) {
						found.push(`${x},${y}: ${hit?.tagName ?? 'nothing'}`);
					}
				}
			}
			return found;
		}, UPRIGHT.insets.bottom);
		expect(strangers).toEqual([]);
	},
);

Then('its buttons stay clear of the home bar', async ({ page }) => {
	expect(await outsideSafeArea(sheet(page), { bottom: UPRIGHT.insets.bottom })).toEqual([]);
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
	'its settings are a sheet along the bottom of the screen, with "What should change?" and "Draw" first, and panel 1 still in view above it',
	async ({ page }) => {
		const box = await boxOf(panelSheet(page));
		const bar = await boxOf(bottomBar(page));
		expect(box.width).toBeCloseTo(UPRIGHT.viewport.width, 0);
		// It sits on the bottom bar, which stays in reach.
		expect(box.y + box.height).toBeCloseTo(bar.y, 0);
		// Its first field and the button after it, before the panel's own text.
		const form = panelSheet(page).locator('form').first();
		await expect(form.getByRole('textbox')).toHaveAccessibleName(m.whatShouldChange());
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
