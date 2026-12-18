import { Layer, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlHead } from 'effect/ui/html';
import { ComicsLive } from '#lib/client/layers.ts';
import { ListComics } from '#lib/features/comics/client/list-comics.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import { type Locale, LocaleSchema } from '#lib/features/settings/contracts/language.ts';
import { type ThemeChoice, ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';
import { AppRoute, resolveComicRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { openingSelection, type Selection } from '../workspace/selection';
import { titleOf } from '../library/tiles';
import { Composer } from '../composer/composer';
import { Header } from '../header/header';
import { Library } from '../library/library';
import { NotFound } from '../not-found/not-found';
import { PreferencesLive, PreferencesNoDeps } from '../preferences/preferences';
import { Settings } from '../settings/settings';
import styles from './app.module.css';

// The workspace, page mode and the Reader load on demand, so the Library stays inside its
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

export const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

/**
 * The root: it follows the address, holds the comics for every screen (loaded once,
 * here), and draws the shell: the header, then each screen in `<main>`. The Reader has
 * its own bar instead of the header.
 */
export const AppNoDeps = Html.component({
	name: 'App',
	// The language and theme the page started with, which the Preferences provider takes.
	props: Schema.Struct({ route: AppRoute, locale: LocaleSchema, theme: ThemeChoiceSchema }),
	model: Schema.Struct({ route: AppRoute }),
	message: AppMessage,
	queries: { comics: { query: ListComics, args: () => ({}) } },
	// Read here, so a new language redraws the shell at once (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: ($) => ({ route: $.props.route }),
	update: { ChangedRoute: (_, { route }) => ({ route }) },
	subscriptions: ({ model }) => [
		Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
	],
	// The view reads Preferences, so this runs again after a language switch, and by then
	// Paraglide has the new locale (ChooseLanguage).
	head: () => [
		Head.titleTemplate((title) => `${title} · ${m.tusch()}`),
		HtmlHead.lang(getLocale()),
	],
	view: (h, { route }) => {
		const key = AppRoute.printPath(route);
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
			) =>
			(title: string, comic: Comic) =>
				Workspace(h, {
					key: `workspace-${comic.id}`,
					props: {
						title,
						comic,
						selection: typeof selection === 'function' ? selection(comic) : selection,
						importedCopy,
						deletePage,
					},
					fallback,
				});

		const screen = AppRoute.match(route, {
			Library: () => Library(h, { key }),
			Composer: (r) => {
				const composer = (episodeOf: Comic | null) =>
					Composer(h, {
						key,
						props: {
							title: m.newComic(),
							focusSource: r.search.from === 'first-run',
							mode: episodeOf ? 'episode' : (r.search.mode ?? 'full'),
							episodeOf,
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
			Settings: () => Settings(h, { key }),
			Comic: (r) =>
				ofComic(
					r,
					workspace(openingSelection, r.search.imported === 'copy', r.search.deletePage ?? null),
				),
			Panel: (r) => ofComic(r, workspace({ _tag: 'Panel', panelId: r.params.panelId })),
			Cast: (r) => ofComic(r, workspace({ _tag: 'Character', characterId: r.params.characterId })),
			Page: (r) =>
				ofComic(r, (title, comic) =>
					PageMode(h, { key, props: { title, comic, page: r.params.page }, fallback }),
				),
			Reader: (r) =>
				ofComic(r, (title, comic) => Reader(h, { key, props: { title, comic }, fallback })),
			NotFound: () => NotFound(h, { key, props: { missing: 'address', comicId: null } }),
		});

		const current =
			route._tag === 'Library' ? 'library' : route._tag === 'Settings' ? 'settings' : null;
		const main = h.main.class(styles.main).children(screen);
		// The Reader draws its own bar and main, so its bar is the page's banner; a comic it
		// can't find still shows in the shell's main.
		const readerFound =
			route._tag === 'Reader' &&
			AsyncResult.isSuccess(h.queries.comics) &&
			resolveComicRoute(route, h.queries.comics.value)._tag === 'Found';
		return route._tag === 'Reader'
			? h.div.class(styles.shell).children(readerFound ? screen : main)
			: h.div.class(styles.shell).children(
					// Keyed by the language, so a switch draws it anew in that language; it holds
					// nothing to lose. The current screen reads the language itself.
					Header(h, { key: h.reads.preferences.locale, props: { current } }),
					main,
				);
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
