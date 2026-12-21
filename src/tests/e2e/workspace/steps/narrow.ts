// The workspace on a phone: three tabs and the Generate sheet (#650), and what must stay
// clear of the header, the notch and the home bar on it (REQ-479-7, REQ-479-8, REQ-539-3,
// REQ-539-4, REQ-603-1).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activityCard } from '../../activityCard';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, expectFocus, pressAndExpectFocus, tabTo } from '../../keyboard';
import { openComic, startImage } from '../../panelImages';
import { ON_ITS_SIDE, setSafeArea, UPRIGHT } from '../../safeArea';
import { VIEWS } from '../../views';
import { WorkspacePage } from '../pages/workspacePage';

const VIEW_TABS: Record<string, () => string> = {
	Pages: m.pagesTab,
	Panel: m.inspectorPanel,
	Cast: m.inspectorCast,
};

/** What a When step found, for its Then step: kept per page, as scenarios run in parallel. */
const FOUND = new WeakMap<Page, string[]>();
/** The pages whose background didn't fill the screen (REQ-479-6). */
const UNFILLED = new WeakMap<Page, string[]>();

const viewTabs = (page: Page) => page.getByRole('tablist', { name: m.workspaceTabs() });
const viewTab = (page: Page, name: string) =>
	viewTabs(page).getByRole('tab', { name: VIEW_TABS[name]!(), exact: true });

/** The Generate drawer, a sheet at the bottom on a phone. */
const sheet = (page: Page) => page.getByRole('form', { name: m.generate(), exact: true });

/**
 * Picks a narrow tab by keyboard: Tab reaches the chosen one, the arrows move, Enter picks.
 * Each arrow press waits until focus has moved (#743): the check runs after the tabs draw the
 * press, so under load a press no longer overshoots the tab.
 */
async function pickTab(page: Page, name: string) {
	const target = viewTab(page, name);
	const tabs = viewTabs(page).getByRole('tab');
	const chosen = viewTabs(page).locator('[role="tab"][aria-selected="true"]');
	await tabTo(page, chosen);
	const names = await tabs.allInnerTexts();
	const from = names.indexOf(await chosen.innerText());
	const to = names.indexOf(VIEW_TABS[name]!());
	expect(from).toBeGreaterThanOrEqual(0);
	expect(to).toBeGreaterThanOrEqual(0);
	// The arrows wrap, so Right reaches every tab.
	for (let step = 1; step <= (to - from + names.length) % names.length; step++) {
		await pressAndExpectFocus(page, 'ArrowRight', tabs.nth((from + step) % names.length));
	}
	await expectFocus(page, target);
	await page.keyboard.press('Enter');
	await expect(target).toHaveAttribute('aria-selected', 'true');
}

/** Opens panel `number` on a phone: the comic opens on its Pages tab, with the storyboard. */
async function openPanelOnPhone(page: Page, ctx: Ctx, number: number) {
	await page.setViewportSize(UPRIGHT.viewport);
	await gotoHydrated(page, ctx.comicUrl!);
	const workspace = new WorkspacePage(page);
	await workspace.openPanel(number);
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

When(
	/^I switch to the "(Pages|Panel|Cast)" tab, then "(Pages|Panel|Cast)", then back to "(Pages|Panel|Cast)"$/,
	async ({ page }, first: string, second: string, third: string) => {
		for (const name of [first, second, third]) {
			await pickTab(page, name);
		}
	},
);

Then('the stage still shows panel 2', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.position(2)).toBeVisible();
	await expect(page).toHaveURL(/\/panel\//);
});

When(
	'I start an image for its first panel on a phone and switch to the "Pages" tab while it runs',
	async ({ page, ctx }) => {
		await page.setViewportSize(UPRIGHT.viewport);
		await startImage(page, ctx, { hold: true }, 1);
		await expect(activityCard(page, 'panel', 'running')).toBeVisible();
		await pickTab(page, 'Pages');
	},
);

Then('the activity card with "Cancel generation" shows above the storyboard', async ({ page }) => {
	const card = activityCard(page, 'panel', 'running');
	const workspace = new WorkspacePage(page);
	await expect(card).toBeVisible();
	await expect(card.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
	await expect(workspace.storyboard).toBeVisible();
	expect((await boxOf(card)).y).toBeLessThan((await boxOf(workspace.storyboard)).y);
});

When('I open Generate on its first panel on a phone', async ({ page, ctx }) => {
	const workspace = await openPanelOnPhone(page, ctx, 1);
	await activate(page, workspace.generate);
	await expect(sheet(page)).toBeVisible();
});

Then('it is a sheet along the bottom of the screen, below the image', async ({ page }) => {
	const box = await boxOf(sheet(page));
	const { width, height } = UPRIGHT.viewport;
	expect(box.x).toBeCloseTo(0, 0);
	expect(box.width).toBeCloseTo(width, 0);
	expect(box.y + box.height).toBeCloseTo(height, 0);
	// Panel 1 has no image yet: its empty frame stands where the image will be.
	const frame = await boxOf(new WorkspacePage(page).stage.getByText(m.noPanelImage()));
	expect(frame.y).toBeLessThan(box.y);
});

When('I close the sheet', async ({ page }) => {
	await activate(page, sheet(page).getByRole('button', { name: m.close(), exact: true }));
	await expect(sheet(page)).toHaveCount(0);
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
		await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
		await expect
			.poll(() =>
				page.evaluate(
					() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1,
				),
			)
			.toBe(true);
		found.push(
			...(await outsideSafeArea(page.getByRole('main'), { bottom: UPRIGHT.insets.bottom })),
		);
	}
	FOUND.set(page, found);
});

Then('every control at the bottom of the screen stays clear of the home bar', async ({ page }) => {
	expect(FOUND.get(page)).toEqual([]);
});

/** Scrolls to the page's end and waits until it is there. */
async function scrollToEnd(page: Page) {
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect
		.poll(() =>
			page.evaluate(
				() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1,
			),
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
	'I open the Generate sheet on a panel and the "Delete panel" confirmation',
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
	'I open Generate on its second panel and scroll so content passes under the sheet',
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

When('I open its first panel on a phone and scroll down', async ({ page, ctx }) => {
	await openPanelOnPhone(page, ctx, 1);
	// A low screen makes the panel scroll, the way a long one does.
	await page.setViewportSize({ width: UPRIGHT.viewport.width, height: 480 });
	await scrollToBottom(page);
});

Then(
	'the "Pages", "Panel" and "Cast" tabs stay just below the title bar, not hidden behind it',
	async ({ page }) => {
		expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
		// The bar holds the title, Read and Export, and the tabs under them (#794).
		const title = await boxOf(page.getByRole('heading', { level: 1 }));
		expect(title.y).toBeGreaterThanOrEqual(0);
		for (const name of Object.keys(VIEW_TABS)) {
			const tab = await boxOf(viewTab(page, name));
			expect(tab.y).toBeGreaterThanOrEqual(title.y + title.height - 0.5);
			// In the sticky bar: on screen however far the page has scrolled.
			expect(tab.y + tab.height).toBeLessThanOrEqual(page.viewportSize()!.height);
		}
	},
);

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
				const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 1);
				const covered = hit !== null && !el.contains(hit) && !hit.contains(el);
				return box.top < under - 0.5 || box.bottom > window.innerHeight + 0.5 || covered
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

Then('every control I reach is fully visible below the title bar', async ({ page }) => {
	expect(FOUND.get(page)).toEqual([]);
});
