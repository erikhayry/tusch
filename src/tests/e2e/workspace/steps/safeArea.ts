// What must stay clear of the notch, the home bar and the rounded corners (REQ-479-7, REQ-479-8,
// REQ-603-1).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { ON_ITS_SIDE, setSafeArea, UPRIGHT } from '../../safeArea';
import { VIEWS } from '../../views';
import { WorkspacePage } from '../pages/workspacePage';
import { FOUND, type Insets, openPanelOnPhone, outsideSafeArea, sheet } from '../phone';

/** The pages whose background didn't fill the screen (REQ-479-6). */
const UNFILLED = new WeakMap<Page, string[]>();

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
