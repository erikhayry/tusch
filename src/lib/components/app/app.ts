import { Layer, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlHead, HtmlSubscription } from 'effect/ui/html';
import { ComicsLive } from '#lib/client/layers.ts';
import { ListComics } from '#lib/features/comics/client/list-comics.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import { type Locale, LocaleSchema } from '#lib/features/settings/contracts/language.ts';
import { type ThemeChoice, ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';
import { AppRoute, resolveComicRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { openingSelection, panelImageTarget, type Selection } from '../workspace/selection';
import { titleOf } from '../library/tiles';
import { Composer } from '../composer/composer';
import { Header } from '../header/header';
import { Library } from '../library/library';
import { NotFound } from '../not-found/not-found';
import { PreferencesLive, PreferencesNoDeps } from '../preferences/preferences';
import { Settings } from '../settings/settings';
import styles from './app.module.css';

// The workspace, page mode, the kids cover and panel screens and the Reader load on demand, so the Library stays inside its
// web vitals budget (REQ-039). Nothing else may import their modules.
const Workspace = Component.lazy('Workspace', () =>
	import('../workspace/workspace').then((module) => module.Workspace),
);
const PageMode = Component.lazy('PageMode', () =>
	import('../page-mode/page-mode').then((module) => module.PageMode),
);
const Reader = Component.lazy('Reader', () =>
	import('../reader/reader').then((module) => module.Reader),
);
// A kids comic's cover screen (#758).
const KidsCover = Component.lazy('KidsCover', () =>
	import('../kids-cover/kids-cover').then((module) => module.KidsCover),
);
// A kids comic's panel screen, where the child writes and the AI draws (#755).
const KidsPanel = Component.lazy('KidsPanel', () =>
	import('../kids-panel/kids-panel').then((module) => module.KidsPanel),
);
// A comic's panel image, which the workspace and page mode both show (#738).
const PanelImage = Component.lazy('PanelImage', () =>
	import('../workspace/panel-image').then((module) => module.PanelImage),
);

export const AppMessage = UiSchema.TaggedEnum({
	ChangedRoute: { route: AppRoute },
	Drawing: { panelId: Schema.NullOr(Schema.String) },
	PickedPagePanel: { panelId: Schema.NullOr(Schema.String) },
	AskedDraw: {},
	ChangedWide: { wide: Schema.Boolean },
});

/** From the breakpoint a page is edited on the canvas, so page edit mode is a phone's (#800). */
const WIDE = '(min-width: 48em)';

/**
 * Whether a route opens page edit mode: a page's `mode=edit` on a phone only, until row 19.
 * While the width is not yet known it is neither, so nothing opens and closes again.
 */
const pageModeOf = (route: AppRoute, wide: boolean | null): boolean | null =>
	route._tag !== 'Page' || route.search.mode !== 'edit' ? false : wide === null ? null : !wide;

/** The comic a route opens in the workspace or page mode, which holds its panel image. */
const editedComicId = (route: AppRoute): string | null =>
	route._tag === 'Comic' || route._tag === 'Panel' || route._tag === 'Cast' || route._tag === 'Page'
		? route.params.comicId
		: null;

const LIBRARY: AppRoute = { _tag: 'Library', params: {}, search: {} };

/** The routes drawn as a dialog over another screen: New comic (#789) and Settings (#793). */
const isOverlay = (route: AppRoute) => route._tag === 'Composer' || route._tag === 'Settings';

/**
 * The screen an overlay is drawn over. Settings keeps the screen it was opened from (#793);
 * New comic keeps the comic it was opened from for a new episode of it (#791). Moving within
 * an overlay keeps what it is over. With nothing to keep, as after a reload, the library is.
 */
const underOf = (route: AppRoute, before: AppRoute, under: AppRoute | null): AppRoute | null => {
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
const OVERLAY_TITLES: Partial<Record<AppRoute['_tag'], () => string>> = {
	Composer: () => m.newComic(),
	Settings: () => m.settings(),
};

/** The route whose comic is open: under an overlay, the one it was opened over. */
const openRoute = (model: { readonly route: AppRoute; readonly under: AppRoute | null }) =>
	model.under ?? model.route;

/**
 * New comic shows as a dialog over the library, unless it is a new episode of a comic the
 * library hasn't loaded or doesn't have: that shows in the shell's main (REQ-024).
 */
const composerShown = (
	route: Extract<AppRoute, { readonly _tag: 'Composer' }>,
	comics: AsyncResult.AsyncResult<ReadonlyArray<Comic>, unknown>,
) =>
	route.search.episodeOf === undefined ||
	(AsyncResult.isSuccess(comics) && comics.value.some(({ id }) => id === route.search.episodeOf));

/** What the workspace shows for a route of one comic (docs/v2/ux-proposal.md). */
const selectionOf = (route: AppRoute, comic: Comic, wide: boolean | null): Selection | null =>
	route._tag === 'Comic'
		? openingSelection(comic)
		: route._tag === 'Panel'
			? { _tag: 'Panel', panelId: route.params.panelId }
			: route._tag === 'Cast'
				? { _tag: 'Character', characterId: route.params.characterId }
				: // A page's address opens the canvas there, with the page selected (#796, #798).
					route._tag === 'Page' && pageModeOf(route, wide) === false
					? { _tag: 'Page', page: route.params.page }
					: null;

/**
 * The root: it follows the address, holds the comics for every screen (loaded once,
 * here), and draws the shell: the header, then each screen in `<main>`. The Reader has
 * its own bar instead of the header, and the Library its own side panel (#787).
 */
export const AppNoDeps = Html.component({
	name: 'App',
	// The language and theme the page started with, which the Preferences provider takes.
	props: Schema.Struct({ route: AppRoute, locale: LocaleSchema, theme: ThemeChoiceSchema }),
	model: Schema.Struct({
		route: AppRoute,
		/** The route an overlay was opened over, which stays open under it (#791, #793). */
		under: Schema.NullOr(AppRoute),
		/** The panel whose image is being made, marked in the storyboard and page mode. */
		drawing: Schema.NullOr(Schema.String),
		/** The panel picked in page mode, whose image its dock shows. */
		pagePanel: Schema.NullOr(Schema.String),
		/** How many times the editor's Draw or Redraw was pressed, for the panel image (#795). */
		draws: Schema.Number,
		/** Wide enough for the canvas, once the breakpoint has answered (#800). */
		wide: Schema.NullOr(Schema.Boolean),
	}),
	message: AppMessage,
	queries: { comics: { query: ListComics, args: () => ({}) } },
	// Read here, so a new language redraws the shell at once (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
	// A comic's panel image lives while the comic is open in the workspace or page mode, so an
	// image request runs on between them; leaving the comic ends it (#738, REQ-301-4).
	children: ({ model, queries }) => {
		const comicId = editedComicId(openRoute(model));
		const comic =
			comicId !== null && AsyncResult.isSuccess(queries.comics)
				? queries.comics.value.find(({ id }) => id === comicId)
				: undefined;
		const selection = comic ? selectionOf(openRoute(model), comic, model.wide) : null;
		return {
			panelImage:
				comic !== undefined &&
				Component.child(PanelImage, {
					key: comic.id,
					props: {
						comic,
						panelId: selection ? panelImageTarget(comic, selection) : model.pagePanel,
						focusControls: model.draws,
					},
					onEmit: { Drawing: ({ panelId }) => AppMessage.Drawing({ panelId }) },
				}),
		};
	},
}).make({
	init: ($) => ({
		route: $.props.route,
		under: null,
		drawing: null,
		pagePanel: null,
		draws: 0,
		wide: null,
	}),
	update: {
		// Page mode starts with nothing picked. Another comic has no drawing of this one's.
		ChangedRoute: ($, { route }) => {
			const under = underOf(route, $.model.route, $.model.under);
			const open = under ?? route;
			return $.evolve({
				route: () => route,
				under: () => under,
				// Page mode keeps its pick while an overlay opens over it and closes again.
				pagePanel: (picked) => (under !== null || $.model.under !== null ? picked : null),
				drawing: (drawing) =>
					editedComicId(open) === editedComicId(openRoute($.model)) ? drawing : null,
			});
		},
		Drawing: ($, { panelId }) => $.evolve({ drawing: () => panelId }),
		PickedPagePanel: ($, { panelId }) => $.evolve({ pagePanel: () => panelId }),
		AskedDraw: ($) => $.evolve({ draws: (draws) => draws + 1 }),
		ChangedWide: ($, { wide }) => $.evolve({ wide: () => wide }),
	},
	subscriptions: ({ model }) => [
		HtmlSubscription.onMediaQuery(WIDE, (wide) => AppMessage.ChangedWide({ wide })),
		Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
	],
	// The view reads Preferences, so this runs again after a language switch, and by then
	// Paraglide has the new locale (ChooseLanguage).
	head: ($) => {
		const overlay = OVERLAY_TITLES[$.model.route._tag];
		return [
			Head.titleTemplate((title) => `${title} · ${m.tusch()}`),
			HtmlHead.lang(getLocale()),
			// The screen under a dialog sets its title too, and two titles leave it unset, so the
			// dialog's title is the page's (#793).
			...(overlay === undefined
				? []
				: [
						Head.reduce((below) =>
							below.title === undefined ? { title: `${overlay()} · ${m.tusch()}` } : below,
						),
					]),
		];
	},
	view: (h, { route, under, drawing, wide }) => {
		const key = AppRoute.printPath(route);
		const panelImage = h.children.panelImage({ fallback: () => h.text('') });
		// While a lazy screen's chunk loads there is nothing to show yet.
		const fallback = (result: { readonly _tag: string }) =>
			result._tag === 'Failure'
				? h.p.attr('role', 'alert').children(m.viewUnavailable())
				: h.text('');

		/** A screen of one comic, once the comics are loaded: its own, or not found. */
		const ofComic = <Screen>(
			comicRoute: Parameters<typeof resolveComicRoute>[0],
			screen: (title: string, comic: Comic) => Screen,
		) =>
			AsyncResult.match(h.queries.comics, {
				onInitial: () => null,
				onFailure: () => h.p.attr('role', 'alert').children(m.comicsUnreadable()),
				onSuccess: ({ value }) => {
					const resolved = resolveComicRoute(comicRoute, value);
					return resolved._tag === 'Found'
						? screen(titleOf(resolved.comic), resolved.comic)
						: NotFound(h, {
								key,
								props: { missing: resolved.missing, comicId: resolved.comic?.id ?? null },
							});
				},
			});

		// Keyed by the comic, not the address: moving between its panels, its cover and its
		// cast keeps the one workspace and what is open in it.
		const workspace =
			(
				selection: Selection | ((comic: Comic) => Selection),
				importedCopy = false,
				deletePage: number | null = null,
				revealPage: number | null = null,
			) =>
			(title: string, comic: Comic) => {
				const shown = typeof selection === 'function' ? selection(comic) : selection;
				// A kids comic's panels open its own screen, keyed by the panel so each starts
				// with its own words (docs/v2/ux-proposal.md, "Kids mode").
				if (comic.kids && shown._tag === 'Cover') {
					return KidsCover(h, {
						key: `kids-cover-${comic.id}`,
						props: { title, comic },
						slots: { panelImage },
						fallback,
					});
				}
				if (comic.kids && shown._tag === 'Panel') {
					return KidsPanel(h, {
						key: `kids-${shown.panelId}`,
						props: { title, comic, panelId: shown.panelId },
						slots: { panelImage },
						fallback,
					});
				}
				return Workspace(h, {
					key: `workspace-${comic.id}`,
					props: {
						title,
						comic,
						selection: shown,
						importedCopy,
						deletePage,
						revealPage,
						drawing,
					},
					slots: { panelImage },
					onEmit: { AskedDraw: () => AppMessage.AskedDraw() },
					fallback,
				});
			};

		// Each screen is keyed by its own address, so the one under an overlay keeps its key.
		const screenOf = (route: AppRoute, key: string) =>
			AppRoute.match(route, {
				Library: () => Library(h, { key }),
				Composer: (r) => {
					// Its picker offers every comic, the newest first (#791).
					const choices = AsyncResult.isSuccess(h.queries.comics)
						? h.queries.comics.value
								.map((comic) => ({ id: comic.id, title: titleOf(comic) }))
								.toReversed()
						: [];
					const composer = (episodeOf: Comic | null) =>
						Composer(h, {
							key,
							props: {
								title: m.newComic(),
								mode: episodeOf ? 'episode' : (r.search.mode ?? 'full'),
								episodeOf,
								picking: r.search.mode === 'episode',
								choices,
								// Close goes back to what New comic was opened over.
								returnTo: under ?? LIBRARY,
							},
						});
					const { episodeOf } = r.search;
					if (episodeOf === undefined) {
						return composer(null);
					}
					// A new episode needs its comic loaded; one the library lacks is not found (REQ-024).
					return AsyncResult.match(h.queries.comics, {
						onInitial: () => null,
						onFailure: () => h.p.attr('role', 'alert').children(m.comicsUnreadable()),
						onSuccess: ({ value }) => {
							const comic = value.find(({ id }) => id === episodeOf);
							return comic
								? composer(comic)
								: NotFound(h, { key, props: { missing: 'comic', comicId: null } });
						},
					});
				},
				// Close goes back to what Settings was opened over (#793).
				Settings: () => Settings(h, { key, props: { returnTo: under ?? LIBRARY } }),
				Comic: (r) =>
					ofComic(
						r,
						workspace(openingSelection, r.search.imported === 'copy', r.search.deletePage ?? null),
					),
				Panel: (r) => ofComic(r, workspace({ _tag: 'Panel', panelId: r.params.panelId })),
				Cast: (r) =>
					ofComic(r, workspace({ _tag: 'Character', characterId: r.params.characterId })),
				Page: (r) => {
					const pageMode = pageModeOf(r, wide);
					// On a wide screen a page's edit address opens the canvas there instead (#800).
					return pageMode === false
						? ofComic(
								r,
								workspace({ _tag: 'Page', page: r.params.page }, false, null, r.params.page),
							)
						: pageMode === null
							? h.text('')
							: ofComic(r, (title, comic) =>
									PageMode(h, {
										key,
										props: { title, comic, page: r.params.page, drawing },
										slots: { panelImage },
										onEmit: { Picked: ({ panelId }) => AppMessage.PickedPagePanel({ panelId }) },
										fallback,
									}),
								);
				},
				Reader: (r) =>
					ofComic(r, (title, comic) => Reader(h, { key, props: { title, comic }, fallback })),
				NotFound: () => NotFound(h, { key, props: { missing: 'address', comicId: null } }),
			});
		const header = () =>
			// Keyed by the language, so a switch draws it anew in that language; it holds
			// nothing to lose. The current screen reads the language itself.
			Header(h, { key: h.reads.preferences.locale });

		/**
		 * A screen as it fills the window. The Library draws its own side panel and main instead
		 * of the header (#787), and a comic's editor its own frame (#794). The Reader draws its own bar and main, so its bar is the page's
		 * banner; a comic it can't find still shows in the shell's main.
		 */
		const pageOf = (page: AppRoute) => {
			const screen = screenOf(page, AppRoute.printPath(page));
			const main = h.main.class(styles.main).children(screen);
			if (page._tag === 'Library') {
				return [screen];
			}
			const found = (comicPage: Parameters<typeof resolveComicRoute>[0]) =>
				AsyncResult.isSuccess(h.queries.comics) &&
				resolveComicRoute(comicPage, h.queries.comics.value)._tag === 'Found';
			if (page._tag === 'Reader') {
				return [found(page) ? screen : main];
			}
			// A comic's editor is a frame of its own, with its own way back and no header (#794).
			if (
				(page._tag === 'Comic' ||
					page._tag === 'Panel' ||
					page._tag === 'Cast' ||
					page._tag === 'Page') &&
				found(page)
			) {
				return [h.main.class(styles.frame).children(screen)];
			}
			return [header(), main];
		};

		// New comic and Settings are dialogs over the screen they were opened from, or the library
		// (#789, #791, #793). That screen keeps the key it has on its own address, so it and an
		// image it is making carry on, and closing the dialog finds it as it was, with focus back
		// on what opened it (REQ-301-4). A new episode of a comic the library hasn't loaded or
		// doesn't have shows in the shell's main instead (REQ-024).
		const overlaid =
			isOverlay(route) && (route._tag !== 'Composer' || composerShown(route, h.queries.comics));
		return overlaid
			? h.div.class(styles.shell).children(...pageOf(under ?? LIBRARY), screenOf(route, key))
			: h.div.class(styles.shell).children(...pageOf(route));
	},
});

export const App = AppNoDeps.pipe(
	Component.provide([
		{
			provider: PreferencesNoDeps,
			props: (props: { readonly locale: Locale; readonly theme: ThemeChoice }) => ({
				locale: props.locale,
				theme: props.theme,
			}),
		},
		PreferencesLive,
	]),
	Component.provide(ListComics.layer.pipe(Layer.provideMerge(ComicsLive))),
);
