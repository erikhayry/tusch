// Which screen an address shows: the comic it opens, and what a dialog is drawn over.
import type { ComposerMode } from '../composer/composer-input';
import { AsyncResult } from 'effect/reactivity';
import { m } from '#lib/paraglide/messages.js';
import type { AppRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { openingSelection, pageSelection, type Selection } from '../workspace/selection';

/** The comic a route opens in the workspace, which holds its panel image. */
export const editedComicId = (route: AppRoute): string | null =>
	route._tag === 'Comic' || route._tag === 'Panel' || route._tag === 'Cast' || route._tag === 'Page'
		? route.params.comicId
		: null;

export const LIBRARY: AppRoute = { _tag: 'Library', params: {}, search: {} };

/** The routes drawn as a dialog over another screen: New comic (#789) and Settings (#793). */
export const isOverlay = (route: AppRoute) =>
	route._tag === 'Composer' || route._tag === 'Settings';

/**
 * The screen an overlay is drawn over. Settings keeps the screen it was opened from (#793);
 * New comic keeps the comic it was opened from for a new episode of it (#791). Moving within
 * an overlay keeps what it is over. With nothing to keep, as after a reload, the library is.
 */
export const underOf = (
	route: AppRoute,
	before: AppRoute,
	under: AppRoute | null,
): AppRoute | null => {
	if (!isOverlay(route)) {
		return null;
	}
	if (isOverlay(before)) {
		return under;
	}
	if (route._tag === 'Settings') {
		return before;
	}
	const comicId = editedComicId(before);
	return comicId !== null && route._tag === 'Composer' && route.search.episodeOf === comicId
		? before
		: null;
};

/** The title of each overlay, which names the page while it is open. */
export const OVERLAY_TITLES: Partial<Record<AppRoute['_tag'], () => string>> = {
	Composer: () => m.newComic(),
	Settings: () => m.settings(),
};

/** The route whose comic is open: under an overlay, the one it was opened over. */
export const openRoute = (model: { readonly route: AppRoute; readonly under: AppRoute | null }) =>
	model.under ?? model.route;

/**
 * New comic shows as a dialog over the library, unless it is a new episode of a comic the
 * library hasn't loaded or doesn't have: that shows in the shell's main (REQ-024).
 */
export const composerShown = (
	route: Extract<AppRoute, { readonly _tag: 'Composer' }>,
	comics: AsyncResult.AsyncResult<ReadonlyArray<Comic>, unknown>,
) =>
	route.search.episodeOf === undefined ||
	(AsyncResult.isSuccess(comics) && comics.value.some(({ id }) => id === route.search.episodeOf));

/** What the workspace shows for a route of one comic (docs/v2/ux-proposal.md). */
export const selectionOf = (route: AppRoute, comic: Comic): Selection | null => {
	switch (route._tag) {
		case 'Comic':
			return openingSelection(comic);
		case 'Panel':
			return { _tag: 'Panel', panelId: route.params.panelId };
		case 'Cast':
			return { _tag: 'Character', characterId: route.params.characterId };
		// A page's address opens the canvas there, with the page selected (#796, #798).
		case 'Page':
			return pageSelection(comic, route.params.page);
		default:
			return null;
	}
};

/**
 * The kind of comic New comic opens on. With AI switched off only Write it yourself and New
 * episode are left, so an address that names another opens the first (#1028).
 */
export const kindOf = (
	asked: ComposerMode | undefined,
	fromComic: boolean,
	ai: boolean,
): ComposerMode => {
	if (fromComic || asked === 'episode') {
		return 'episode';
	}
	return ai ? (asked ?? 'full') : 'written';
};
