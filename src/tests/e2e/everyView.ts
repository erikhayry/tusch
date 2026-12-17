import { expect, type Page, test } from '@playwright/test';
import type { Ctx } from './bdd';
import { gotoHydrated } from './gotoHydrated';
import { SettingsPage } from './settings/pages/settingsPage';
import { VIEW_NAMES, VIEWS, type ViewName } from './views';

/** What one more view may take on top of the scenario's own timeout. */
const PER_VIEW = 4_000;

/** Waits until the view is still: no request in flight, and no finite animation running. */
export async function settled(page: Page) {
	await page.waitForLoadState('networkidle');
	// A view says it is still loading with aria-busy (Settings until its key status comes).
	await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
	// Scanned mid-fade, colours are part-transparent and fail contrast. A spinner's
	// infinite animation never ends, so only finite ones are awaited.
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.every(
				(animation) =>
					animation.playState !== 'running' ||
					animation.effect?.getComputedTiming().iterations === Infinity,
			),
	);
}

/**
 * How a view with a dialog opens it, so the checks "with its dialog open" see the dialog
 * and the view behind it. Settings asks for models once a key is saved (REQ-480).
 */
const DIALOGS: Partial<Record<ViewName, (page: Page) => Promise<void>>> = {
	settings: async (page) => {
		const settings = new SettingsPage(page);
		await settings.goto();
		await settings.saveKey('sk-every-view');
		await expect(settings.modelsDialog).toBeVisible();
	},
};

/**
 * Opens each view in `names` in turn, as a user gets there, and keeps what `check` found
 * in it. `before` sets up the page (a colour scheme, a width) before the first view.
 */
export async function eachView(
	page: Page,
	ctx: Ctx,
	check: (page: Page, name: ViewName) => Promise<string[]>,
	{
		names = VIEW_NAMES,
		before,
		withDialog = false,
	}: { names?: readonly ViewName[]; before?: () => Promise<void>; withDialog?: boolean } = {},
) {
	test.info().setTimeout(test.info().timeout + names.length * PER_VIEW);
	await before?.();
	const findings: Record<string, string[]> = {};
	ctx.findings = findings;
	for (const name of names) {
		await gotoHydrated(page, VIEWS[name]);
		if (withDialog) {
			await DIALOGS[name]?.(page);
		}
		findings[name] = await check(page, name);
	}
}

/** Only the views where something was found. */
export const failing = (byView: Record<string, string[]> = {}) =>
	Object.fromEntries(Object.entries(byView).filter(([, list]) => list.length > 0));

/** Passes when every view was checked and none had a finding. */
export function expectNoFindings(byView: Record<string, string[]> | undefined) {
	expect(Object.keys(byView ?? {}), 'no view was checked').not.toHaveLength(0);
	expect(failing(byView)).toEqual({});
}
