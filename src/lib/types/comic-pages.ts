import type { Comic, Panel, PageLayout } from './index.ts';

/** The cells each layout has: a page holds this many panels (REQ-496-1). */
export const PANELS_PER_LAYOUT: Record<PageLayout, number> = {
	one: 1,
	'two-stacked': 2,
	'two-side-by-side': 2,
	'big-and-two-small': 3,
	'four-grid': 4,
};

export interface PlacedPanel {
	panel: Panel;
	/** Position in the comic, 0-based: the panel's number is this plus one. */
	index: number;
}

export interface PlacedPage {
	/** 1-based, as the page is named to the user. */
	number: number;
	layout: PageLayout;
	panels: PlacedPanel[];
}

/**
 * The comic's pages: panels fill them in order, each page as many as its layout has cells.
 * The last page may hold fewer panels than cells; its other cells stay empty.
 */
export function pagesOf(comic: Pick<Comic, 'panels' | 'pages'>): PlacedPage[] {
	const pages: PlacedPage[] = [];
	let start = 0;
	while (start < comic.panels.length) {
		const layout: PageLayout = comic.pages?.[pages.length]?.layout ?? 'one';
		const panels = comic.panels
			.slice(start, start + PANELS_PER_LAYOUT[layout])
			.map((panel, offset) => ({ panel, index: start + offset }));
		pages.push({ number: pages.length + 1, layout, panels });
		start += PANELS_PER_LAYOUT[layout];
	}

	return pages;
}
