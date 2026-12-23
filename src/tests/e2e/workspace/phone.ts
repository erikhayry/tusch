// Opens a comic, or a panel of it, on a phone, and measures what is on its screen.
import { expect, type Locator, type Page } from '@playwright/test';
import type { Ctx } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';
import { UPRIGHT } from '../safeArea';
import { WorkspacePage } from './pages/workspacePage';
import { canvas } from './canvas';
import { focusWithin } from './tabs';
import { bottomBar } from './toolbar';

/** What a When step found, for its Then step: kept per page, as scenarios run in parallel. */
export const FOUND = new WeakMap<Page, string[]>();

/** The Redraw box, a sheet at the bottom on a phone (#802). */
export const sheet = (page: Page) => new WorkspacePage(page).box;
/** A phone's sheet of the selected panel or page, in the inspector region (#810). */
export const panelSheet = (page: Page) => new WorkspacePage(page).inspector.getByRole('dialog');

/** `locator` starts on screen above `y`, once the page has glided there. */
export async function expectAbove(locator: Locator, y: number) {
	await expect(async () => {
		const box = await boxOf(locator);
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(box.y).toBeLessThan(y);
	}).toPass();
}

/** Opens the comic on a phone, at its canvas of stacked pages. */
export async function openOnPhone(page: Page, ctx: Ctx) {
	await page.setViewportSize(UPRIGHT.viewport);
	await gotoHydrated(page, ctx.comicUrl!);
	await expect(canvas(page)).toBeVisible();
	await expect(bottomBar(page)).toBeVisible();
}

/** Opens panel `number` on a phone from the Pages list, which opens its sheet. */
export async function openPanelOnPhone(page: Page, ctx: Ctx, number: number) {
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
export const boxOf = async (locator: Locator) => {
	const box = await locator.boundingBox();
	expect(box).not.toBeNull();
	return box!;
};

export type Insets = { top?: number; right?: number; bottom?: number; left?: number };

/**
 * The controls in `scope` that are on screen but reach into the notch, the home bar or a
 * rounded corner. With `whole`, `scope`'s own box must stay clear too (a dialog); a sheet's
 * background may not.
 */
export async function outsideSafeArea(scope: Locator, insets: Insets, whole = false) {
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
