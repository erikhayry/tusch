// What the workspace shows: the cover, a panel or a character, from the address
// (docs/v2/ux-proposal.md, "Comic workspace"). Pure, so each is tested on its own.
import { Schema } from 'effect';
import { isInComic, pagesOf, placeOf } from '#lib/features/comics/client/comic-pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { COVER_ID, type Comic, isPanelsComic, type Panel } from '#lib/types/comic.ts';

export const SelectionSchema = Schema.TaggedUnion({
	Cover: {},
	Panel: { panelId: Schema.String },
	Character: { characterId: Schema.String },
	/** A page, counted from 1 as its address has it: its settings button picks it (#798, #890). */
	Page: { page: Schema.Number },
});
export type Selection = typeof SelectionSchema.Type;

/**
 * What a page's address selects: the page, or in a Panels comic, which shows no pages, its first
 * panel; the cover when it shows none (#896).
 */
export const pageSelection = (comic: Comic, page: number): Selection => {
	if (!isPanelsComic(comic)) {
		return { _tag: 'Page', page };
	}
	const panelId = pagesOf(comic)[page - 1]?.slots.find((id) => id !== null);
	return panelId ? { _tag: 'Panel', panelId } : { _tag: 'Cover' };
};

/** One string per selection, to tell whether it changed. */
export const selectionKey = (selection: Selection) => {
	switch (selection._tag) {
		case 'Panel':
			return `panel:${selection.panelId}`;
		case 'Character':
			return `character:${selection.characterId}`;
		case 'Page':
			return `page:${selection.page}`;
		default:
			return 'cover';
	}
};

/** Where a panel sits in reading order, and its neighbours, for "Panel 3 of 12". */
export type PanelPlace = {
	readonly panel: Panel;
	readonly number: number | null;
	readonly total: number;
	readonly previous: Panel | null;
	readonly next: Panel | null;
};

/**
 * A panel out of the comic has no number, and the panels left close the gap (#798, Decision 2):
 * those in the comic come first, so a panel's number is its place among them. One out of the
 * comic is placed among the others out of it, with `number` null.
 */
export function panelPlace(comic: Comic, panelId: string): PanelPlace | null {
	const inComic = comic.panels.filter(({ id }) => isInComic(comic, id));
	const out = comic.panels.filter(({ id }) => !isInComic(comic, id));
	const shown = isInComic(comic, panelId) ? inComic : out;
	const index = shown.findIndex(({ id }) => id === panelId);
	const panel = shown[index];
	if (!panel) {
		return null;
	}
	return {
		panel,
		number: shown === inComic ? index + 1 : null,
		total: inComic.length,
		previous: shown[index - 1] ?? null,
		next: shown[index + 1] ?? null,
	};
}

/** The canvas's cover, its "Not in comic" area, and each page, by its number from 1. */
export const CANVAS_COVER_ID = 'canvas-cover';
export const CANVAS_OUT_ID = 'canvas-out';
export const canvasPageId = (number: number) => `canvas-page-${number}`;
/** A panel in a Panels comic, whose canvas has no pages. */
export const canvasPanelId = (panelId: string) => `canvas-panel-${panelId}`;

/**
 * What the Redraw box opens beside on the canvas (#802): the panel's page, the panel itself in
 * a Panels comic (#1004), or "Not in comic" for a panel out of the comic, and the cover for the
 * cover (#803).
 */
export const canvasAnchorId = (comic: Comic, panelId: string) => {
	if (panelId === COVER_ID) {
		return CANVAS_COVER_ID;
	}
	const place = isInComic(comic, panelId) ? placeOf(pagesOf(comic), panelId) : undefined;
	if (place === undefined) {
		return CANVAS_OUT_ID;
	}
	return isPanelsComic(comic) ? canvasPanelId(panelId) : canvasPageId(place.page + 1);
};

/** The bottom bar's Draw or Redraw, which opens the Redraw box too (#802). */
export const DRAW_BUTTON_ID = 'editor-draw';

/** The bottom bar's Add panel, which opens the add box (#805). */
export const ADD_BUTTON_ID = 'editor-add-panel';

/** The left panel's tabs (#794): the pages and panels, or the cast. */
export const LeftTabSchema = Schema.Literals(['pages', 'cast']);
export type LeftTab = typeof LeftTabSchema.Type;

/** The left panel's tab a selection opens: a character the Cast tab, else Pages. */
export const tabFor = (selection: Selection): LeftTab =>
	selection._tag === 'Character' ? 'cast' : 'pages';

/** What the workspace calls a comic: the badge that explains why some controls are missing. */
export const ComicKindSchema = Schema.Literals(['generated', 'strip', 'written', 'kids']);
export type ComicKind = typeof ComicKindSchema.Type;

export const kindOf = (comic: Comic): ComicKind => {
	if (comic.kids) {
		return 'kids';
	}
	if (comic.written) {
		return 'written';
	}
	return comic.layout === 'strip' ? 'strip' : 'generated';
};

/**
 * What the comic's own address opens on. A quick strip has no cover (REQ-583-2, REQ-585-1), so
 * it opens on its first panel; with no panel left, on the cover, which still resolves (#723).
 * A kids comic opens on its cover screen (#758).
 */
export const openingSelection = (comic: Comic): Selection => {
	const [first] = comic.panels;
	const kind = kindOf(comic);
	return kind === 'strip' && first !== undefined
		? { _tag: 'Panel', panelId: first.id }
		: { _tag: 'Cover' };
};

/** The image a panel or the cover shows: portrait first, as the stage does. */
export const shownVariant = (image: Comic['cover']) => image?.portrait ?? image?.landscape;

/** The comic's address for a selection, so each panel and character keeps its own (REQ-023). */
export const hrefOf = (comicId: string, selection: Selection) => {
	switch (selection._tag) {
		case 'Cover':
			return AppRoute.Comic.href({ params: { comicId } });
		case 'Panel':
			return AppRoute.Panel.href({ params: { comicId, panelId: selection.panelId } });
		case 'Character':
			return AppRoute.Cast.href({ params: { comicId, characterId: selection.characterId } });
		case 'Page':
			return AppRoute.Page.href({ params: { comicId, page: selection.page }, search: {} });
	}
};

/**
 * Whose image the workspace's stage makes: the selected panel, or the cover. A strip has no
 * cover to make (REQ-583), and a character or a panel the comic lacks has none.
 */
export const panelImageTarget = (comic: Comic, selection: Selection): string | null => {
	if (selection._tag === 'Panel') {
		return comic.panels.find(({ id }) => id === selection.panelId)?.id ?? null;
	}
	return selection._tag === 'Cover' && comic.layout !== 'strip' ? COVER_ID : null;
};

/** The brief's label: what should change in an image, or what to add before the first (#983). */
export const briefLabel = (image: Comic['cover']) =>
	image === undefined ? m.anythingToAdd() : m.whatShouldChange();
