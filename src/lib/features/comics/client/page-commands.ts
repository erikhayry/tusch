// The domain commands on a comic's pages: where each panel is, and the layouts.
import { Effect, Schema } from 'effect';
import type { ComicPage, PageLayout } from '#lib/types/comic.ts';
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import {
	addPageIn,
	deletePageIn,
	layoutPageIn,
	movePanelIn,
	movePanelInOrder,
	putBackIn,
	pagesOf,
	withPages,
} from './comic-pages';
import { changeComic } from './comic-repository';

/** The pages can't change so: the place isn't there, or the page to delete holds a panel. */
export class PagesChangeError extends Schema.TaggedError<PagesChangeError>()('PagesChangeError', {
	comicId: Schema.String,
}) {}

/** Runs `change` on the comic's pages, storing them, in one write. */
export const changePages = (
	comicId: string,
	change: (pages: ReadonlyArray<ComicPage>) => ReadonlyArray<ComicPage> | undefined,
) =>
	changeComic(comicId, (comic) => {
		const pages = change(pagesOf(comic));
		return pages === undefined
			? Effect.fail(new PagesChangeError({ comicId }))
			: Effect.succeed(withPages(comic, pages));
	});

/** Moves a panel to a slot or a tray; the panels' numbers follow their pages (REQ-593). */
export const movePanel = Effect.fn('movePanel')(function* (
	comicId: string,
	panelId: string,
	to: PanelPlace,
) {
	yield* changePages(comicId, (pages) => movePanelIn(pages, panelId, to));
});

/** Puts a panel at `index` in a Panels comic's order; its pages stay as they are (#896). */
export const reorderPanel = Effect.fn('reorderPanel')(function* (
	comicId: string,
	panelId: string,
	index: number,
) {
	yield* changePages(comicId, (pages) => movePanelInOrder(pages, panelId, index));
});

/** Puts a panel kept out of the comic back in, on its own page (#798). */
export const putPanelBack = Effect.fn('putPanelBack')(function* (comicId: string, panelId: string) {
	yield* changePages(comicId, (pages) => putBackIn(pages, panelId));
});

/** Adds an empty page at the end (REQ-593-7). */
export const addPage = Effect.fn('addPage')(function* (comicId: string) {
	yield* changePages(comicId, addPageIn);
});

/** Deletes an empty page (REQ-593-8). */
export const deletePage = Effect.fn('deletePage')(function* (comicId: string, page: number) {
	yield* changePages(comicId, (pages) => deletePageIn(pages, page));
});

/** Sets a page's layout, at once, in one write (REQ-594-3, #798). */
export const setPageLayout = Effect.fn('setPageLayout')(function* (
	comicId: string,
	page: number,
	layout: PageLayout,
) {
	yield* changePages(comicId, (pages) => layoutPageIn(pages, page, layout));
});
