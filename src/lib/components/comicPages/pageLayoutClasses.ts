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
