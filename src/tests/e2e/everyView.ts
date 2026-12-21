import { expect, type Page, test } from '@playwright/test';
import type { Ctx } from './bdd';
import { createComic } from './createdComic';
import { gotoHydrated } from './gotoHydrated';
import { drawKidsPanel, KIDS_COMIC, startKidsComic } from './kidsComic';
import { WorkspacePage } from './workspace/pages/workspacePage';
import { LibraryPage } from './library/pages/libraryPage';
import { SettingsPage } from './settings/pages/settingsPage';
import { pickOnCanvas } from './pageLayouts';
import { storedComic } from './storage';
import { type ComicIds, VIEW_NAMES, VIEWS, type ViewName } from './views';

/** The breakpoint, in px, from which the canvas edits a page (48em). */
const WIDE_FROM = 768;

/** What making the comics the views of a comic share may take, three kids pictures included. */
const MAKING_A_COMIC = 45_000;

const comics = new WeakMap<Page, Promise<ComicIds>>();

/**
 * The comic this page's views of a comic show: made through the UI the first time a view
 * needs it, then shared by every view the scenario opens (docs/rules/testing.md).
 */
export function comicIds(page: Page): Promise<ComicIds> {
	let ids = comics.get(page);
	if (!ids) {
		ids = (async () => {
			test.info().setTimeout(test.info().timeout + MAKING_A_COMIC);
			const address = await createComic(page);
			const comic = await storedComic(page, address);
			const [panel] = comic.panels;
			const [character] = comic.characters;
			if (!panel || !character) {
				throw new Error('The mocked comic has no panel or no character');
			}
			// A kids comic too, for its own screens: panel 1 not drawn yet, panel 2 drawn, with
			// Talk to the AI under it, and panel 3 redrawn, with both pictures to choose from.
			const kidsAddress = await startKidsComic(page, KIDS_COMIC);
			const kidsPicture = await drawKidsPanel(page, 'Mira and Cat fly a red kite', 'Cat');
			const kidsChoice = await drawKidsPanel(
				page,
				'The kite gets stuck in a tall tree',
				'Cat',
				'Make the tree taller',
			);
			const kids = await storedComic(page, kidsAddress);
			return {
				comic: comic.id,
				panel: panel.id,
				character: character.id,
				kidsComic: kids.id,
				kidsPanel: kids.panels[0]?.id ?? '',
				kidsPicture,
				kidsChoice,
			};
		})();
		comics.set(page, ids);
	}
	return ids;
}

/** A view's address; a view of a comic gets this page's comic. */
export async function viewPath(page: Page, name: ViewName): Promise<string> {
	const view = VIEWS[name];
	return typeof view === 'string' ? view : view(await comicIds(page));
}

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
 * and the view behind it. Settings asks for models once a key is saved (REQ-480), the
 * Library asks before it deletes a comic (REQ-454-1), and a comic opens its Comic details
 * sheet, an overlay with no address of its own (REQ-103-1). Page mode picks a panel, which
 * opens its inspector: a sheet along the bottom on a narrow screen (#721).
 */
const DIALOGS: Partial<Record<ViewName, (page: Page) => Promise<void>>> = {
	comic: async (page) => {
		await new WorkspacePage(page).openDetails();
	},
	// Page edit mode, with a panel picked, is a phone's; from 48em the address opens the
	// canvas at the page (#800).
	page: async (page) => {
		if ((page.viewportSize()?.width ?? 0) < WIDE_FROM) {
			await pickOnCanvas(page, 1);
		}
	},
	libraryTiles: async (page) => {
		const library = new LibraryPage(page);
		await library.chooseDelete(library.tiles.first());
	},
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
		await gotoHydrated(page, await viewPath(page, name));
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
