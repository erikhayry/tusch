// Every address in the app (docs/v2/ux-proposal.md, "Information architecture"). Build
// links with `AppRoute.<Route>.href(...)`, never by hand. A path whose params don't
// decode is not found, like a path no route has.
import { Schema } from 'effect';
import { Route } from 'effect/ui';
import type { Comic } from './types/comic';

const Id = Schema.String.check(Schema.isUUID());
/** A page as the user counts it, from 1. */
const PageNumber = Schema.FiniteFromString.check(Schema.isInt(), Schema.isGreaterThan(0));

export const AppRoute = Route.union({
	Library: Route.make('/'),
	// The first run opens the composer with the cursor in its source field
	// (docs/v2/ux-proposal.md, "First run and settings"); `mode=strip` opens it on Quick strip,
	// `mode=kids` on Kids comic, and `episodeOf` on New episode, with that comic's characters (REQ-499).
	Composer: Route.make('/new', {
		search: {
			from: Schema.optional(Schema.Literals(['first-run'])),
			// `episode` opens New episode with its comic picker (#791); `episodeOf` names the comic.
			mode: Schema.optional(Schema.Literals(['strip', 'written', 'kids', 'episode'])),
			episodeOf: Schema.optional(Id),
		},
	}),
	Settings: Route.make('/settings'),
	// `imported=copy` says the comic was just imported beside the one it copies (REQ-493-2).
	// `deletePage=n` is the page tools' Delete page: it leaves the page's address first, and the
	// storyboard deletes the page once it shows, then drops the value (#721).
	Comic: Route.make('/comic/:comicId', {
		params: { comicId: Id },
		search: {
			imported: Schema.optional(Schema.Literals(['copy'])),
			deletePage: Schema.optional(PageNumber),
		},
	}),
	Panel: Route.make('/comic/:comicId/panel/:panelId', { params: { comicId: Id, panelId: Id } }),
	// A page's address opens the canvas at that page (#796). `mode=edit` was page edit mode's,
	// which the canvas replaced (#810): an address saved with it still opens the page.
	Page: Route.make('/comic/:comicId/page/:page', {
		params: { comicId: Id, page: PageNumber },
		search: { mode: Schema.optional(Schema.Literals(['edit'])) },
	}),
	Cast: Route.make('/comic/:comicId/cast/:characterId', {
		params: { comicId: Id, characterId: Id },
	}),
	Reader: Route.make('/comic/:comicId/read', { params: { comicId: Id } }),
	NotFound: Route.make('/*'),
});
export type AppRoute = typeof AppRoute.Type;

/** What an address named that isn't there (REQ-024). */
export const MissingSchema = Schema.Literals(['address', 'comic', 'panel', 'page', 'character']);
export type Missing = typeof MissingSchema.Type;

type ComicRoute = Extract<AppRoute, { readonly params: { readonly comicId: string } }>;

/** A comic route's comic, or what it names that the library doesn't have. */
export type Resolved =
	| { readonly _tag: 'Found'; readonly comic: Comic }
	| { readonly _tag: 'Missing'; readonly missing: Missing; readonly comic: Comic | null };

/** Finds what a comic route names in the stored comics, so a route shows its data or not found. */
export function resolveComicRoute(route: ComicRoute, comics: ReadonlyArray<Comic>): Resolved {
	const comic = comics.find(({ id }) => id === route.params.comicId);
	if (!comic) {
		return { _tag: 'Missing', missing: 'comic', comic: null };
	}
	const missing = (what: Missing): Resolved => ({ _tag: 'Missing', missing: what, comic });
	switch (route._tag) {
		case 'Panel':
			return comic.panels.some(({ id }) => id === route.params.panelId)
				? { _tag: 'Found', comic }
				: missing('panel');
		case 'Cast':
			return comic.characters.some(({ id }) => id === route.params.characterId)
				? { _tag: 'Found', comic }
				: missing('character');
		case 'Page':
			// Without stored pages, every panel is on a page of its own (REQ-593).
			return route.params.page <= (comic.pages?.length ?? comic.panels.length)
				? { _tag: 'Found', comic }
				: missing('page');
		default:
			return { _tag: 'Found', comic };
	}
}
