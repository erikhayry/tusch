import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { activate } from './keyboard';
import { openThemeMenu } from './theme';
import { createCompleteComic } from './createdComic';
import { generatingDialog, holdImageRequestsForever } from './generatingOverlay';
import { gotoHydrated } from './gotoHydrated';
import { setImageFormat } from './imageFormat';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

/** Views whose path needs no comic. */
export const PATHS = {
	landing: '/',
	create: '/comic/create',
	'not-found': `/comic/${MISSING_ID}`,
	settings: '/settings',
	// The home page with the Theme menu open (REQ-419).
	'theme-menu': '/',
} as const;

type StaticViewName = keyof typeof PATHS;
type ComicRef = Pick<Comic, 'id' | 'panels'>;

function firstPanel({ id, panels }: ComicRef): string {
	const [panel] = panels;
	if (!panel) {
		throw new Error(`comic ${id} has no panel`);
	}
	return `/comic/${id}/${panel.id}`;
}

/**
 * Views of a comic, made through the UI before the view opens (`openView`). Every panel
 * of that comic has both variants, so "Generate new image" opens the generating dialog.
 */
const COMIC_PATHS = {
	comic: ({ id }: ComicRef) => `/comic/${id}`,
	panel: firstPanel,
	'mobile-panel': firstPanel,
	// The same panel on a portrait-only comic: the Portrait/Landscape switch (REQ-279-1).
	'panel-single-format': firstPanel,
	view: ({ id }: ComicRef) => `/comic/${id}/view`,
	raw: ({ id }: ComicRef) => `/comic/${id}/raw`,
	'panel-generating': firstPanel,
	'mobile-panel-generating': firstPanel,
} satisfies Record<string, (comic: ComicRef) => string>;

type ComicViewName = keyof typeof COMIC_PATHS;

/**
 * Every view of the app, by its screenshot name. The screenshot and accessibility
 * tests both visit these; a new view goes here and in `PATHS` or `COMIC_PATHS`.
 */
export const VIEW_NAMES = [
	'landing',
	'theme-menu',
	'create',
	'comic',
	'panel',
	'mobile-panel',
	'panel-single-format',
	'view',
	'raw',
	'not-found',
	'settings',
	'panel-generating',
	'mobile-panel-generating',
] as const satisfies readonly (StaticViewName | ComicViewName)[];

export type ViewName = (typeof VIEW_NAMES)[number];

function isStaticView(name: ViewName): name is StaticViewName {
	return Object.hasOwn(PATHS, name);
}

/** Whether the view shows a comic, which has to be made before it opens. */
export function showsComic(name: ViewName): boolean {
	return !isStaticView(name);
}

/** The view's path; a view of a comic shows `comic`, which it then needs. */
export function viewPath(name: ViewName, comic?: ComicRef): string {
	if (isStaticView(name)) {
		return PATHS[name];
	}
	if (!comic) {
		throw new Error(`the ${name} view shows a comic: make one first`);
	}
	return COMIC_PATHS[name](comic);
}

/**
 * Open a view as a user gets there: a view of a comic first makes a complete one through
 * the UI (no seeded example). Returns the path it opened.
 */
export async function openView(page: Page, name: ViewName): Promise<string> {
	const path = viewPath(name, showsComic(name) ? await createCompleteComic(page) : undefined);
	await gotoHydrated(page, path);
	return path;
}

/** Views shown at the narrow width only; the desktop loop skips them. */
export const NARROW_VIEWS: readonly ViewName[] = ['mobile-panel', 'mobile-panel-generating'];

async function openGeneratingDialog(page: Page) {
	// Held open for good: the request never returns, so the dialog stays up for the capture.
	await holdImageRequestsForever(page);
	await activate(page, page.getByRole('button', { name: m.generateNewImage(), exact: true }));
	await expect(generatingDialog(page)).toBeVisible();
}

/** The open comic becomes portrait-only through the UI, then the same panel is shown again. */
async function showPortraitOnlyPanel(page: Page) {
	const panelPath = new URL(page.url()).pathname;
	const [, , comicId] = panelPath.split('/');
	await setImageFormat(page, comicId, 'portrait');
	await gotoHydrated(page, panelPath);
	await page.waitForLoadState('networkidle');
}

/**
 * What a view shows beyond its path, run after the page has loaded and settled. A view
 * that needs an action (an open dialog) is listed here; plain views need nothing.
 */
export const VIEW_ACTIONS: Partial<Record<ViewName, (page: Page) => Promise<void>>> = {
	'theme-menu': openThemeMenu,
	'panel-generating': openGeneratingDialog,
	'mobile-panel-generating': openGeneratingDialog,
	'panel-single-format': showPortraitOnlyPanel,
};
