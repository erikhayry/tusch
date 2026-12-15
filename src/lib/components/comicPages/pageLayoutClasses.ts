import type { PageLayout } from '#lib/types/index.ts';

/**
 * A page's panels stack one per screen on a phone (REQ-417), so the grid only applies on a
 * landscape screen and in print. Print is always A4 portrait, so its grid is the same as the
 * landscape screen's, with the cells' shapes in `print:` rather than `landscape:`.
 */
export const PAGE_CLASSES: Record<PageLayout, string> = {
	one: '',
	'two-stacked': 'grid gap-2',
	'two-side-by-side': 'grid gap-2 landscape:grid-cols-2 print:grid-cols-2',
	'big-and-two-small': 'grid gap-2 landscape:grid-cols-2 print:grid-cols-2',
	'four-grid': 'grid gap-2 landscape:grid-cols-2 print:grid-cols-2',
};

/** A cell on a landscape screen or in print takes the height of its shape, not the phone's. */
const CELL = 'landscape:h-auto print:h-auto';
const WIDE = `${CELL} landscape:aspect-video print:aspect-video`;
const TALL = `${CELL} landscape:aspect-[3/4] print:aspect-[3/4]`;
const SQUARE = `${CELL} landscape:aspect-[4/5] print:aspect-[4/5]`;

export interface CellShape {
	/** Shape classes for the picture box. */
	classes: string;
	/** Grid placement classes for the cell itself: the grid item, not the picture. */
	span?: string;
	/** Show the portrait file on a landscape screen too: the cell is portrait. */
	portraitOnScreen: boolean;
}

const PORTRAIT: CellShape = { classes: TALL, portraitOnScreen: true };

/** The shape of the panel at `slot` on a page with `layout`; `undefined` for a one-panel page. */
const CELLS: Record<PageLayout, CellShape[]> = {
	one: [],
	'two-stacked': [
		{ classes: WIDE, portraitOnScreen: false },
		{ classes: WIDE, portraitOnScreen: false },
	],
	'two-side-by-side': [PORTRAIT, PORTRAIT],
	// The big panel spans the top row; the two small ones share the row below.
	'big-and-two-small': [
		{
			classes: WIDE,
			span: 'landscape:col-span-2 print:col-span-2',
			portraitOnScreen: false,
		},
		PORTRAIT,
		PORTRAIT,
	],
	'four-grid': [
		{ classes: SQUARE, portraitOnScreen: true },
		{ classes: SQUARE, portraitOnScreen: true },
		{ classes: SQUARE, portraitOnScreen: true },
		{ classes: SQUARE, portraitOnScreen: true },
	],
};

/** The cell shape of the panel at `slot` (0-based within its page); empty for a one-panel page. */
export function cellShape(layout: PageLayout, slot: number): CellShape | undefined {
	return CELLS[layout][slot];
}

/**
 * The Pages card's copy of a page's grid (REQ-594-2): the same columns as a landscape screen at
 * any width, so the copy reads like the page however narrow the card is.
 */
export const PREVIEW_PAGE_CLASSES: Record<PageLayout, string> = {
	one: '',
	'two-stacked': 'grid gap-1',
	'two-side-by-side': 'grid grid-cols-2 gap-1',
	'big-and-two-small': 'grid grid-cols-2 gap-1',
	'four-grid': 'grid grid-cols-2 gap-1',
};

const PREVIEW_WIDE = 'aspect-video';
const PREVIEW_TALL = 'aspect-[3/4]';
const PREVIEW_SQUARE = 'aspect-[4/5]';

const PREVIEW_CELLS: Record<PageLayout, string[]> = {
	one: [PREVIEW_WIDE],
	'two-stacked': [PREVIEW_WIDE, PREVIEW_WIDE],
	'two-side-by-side': [PREVIEW_TALL, PREVIEW_TALL],
	'big-and-two-small': [`${PREVIEW_WIDE} col-span-2`, PREVIEW_TALL, PREVIEW_TALL],
	'four-grid': [PREVIEW_SQUARE, PREVIEW_SQUARE, PREVIEW_SQUARE, PREVIEW_SQUARE],
};

/** The classes of the preview cell at `slot` (0-based) on a page with `layout`. */
export function previewCellClasses(layout: PageLayout, slot: number): string {
	return PREVIEW_CELLS[layout][slot] ?? '';
}
