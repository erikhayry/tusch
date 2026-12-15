import { z } from 'zod';
import {
	ComicSchema,
	PageLayoutEnum,
	PANELS_PER_LAYOUT,
	type Comic,
	type ComicPage,
	type PageLayout,
	type Panel,
} from './index.ts';

export interface PlacedPanel {
	panel: Panel;
	/** Position in the comic, 0-based: the panel's number is this plus one. */
	index: number;
}

export interface PlacedPage {
	/** 1-based, as the page is named to the user. */
	number: number;
	layout: PageLayout;
	/** One per cell of the layout, in order: the panel in it, or null for an empty slot. */
	slots: (PlacedPanel | null)[];
	/** Panels kept on the side of the page: not read, numbered after its slots. */
	side: PlacedPanel[];
}

/** Where a panel goes: a slot (1-based, as the user reads it) or the side of a page. */
export const PanelDestinationSchema = z.union([
	z.object({ page: z.number().int().positive(), slot: z.number().int().positive() }),
	z.object({ page: z.number().int().positive(), side: z.literal(true) }),
]);
export type PanelDestination = z.infer<typeof PanelDestinationSchema>;

const isId = (id: string | null): id is string => id !== null;

export function emptyPage(panelId: string | null = null): ComicPage {
	return { layout: 'one', slots: [panelId], side: [] };
}

/** A page with no panel in a slot or on its side: the only kind the user can delete (REQ-593-8). */
export function isEmptyPage(page: ComicPage): boolean {
	return page.slots.every((id) => id === null) && page.side.length === 0;
}

/** A copy of the pages that can be changed without touching the stored ones. */
function copyPages(pages: readonly ComicPage[]): ComicPage[] {
	return pages.map((page) => ({
		layout: page.layout,
		slots: [...page.slots],
		side: [...page.side],
	}));
}

/**
 * The comic's pages as stored. A comic without stored pages has every panel on a page of its
 * own, one panel each, which is how every comic reads until the user changes a page.
 */
export function storedPagesOf(comic: Pick<Comic, 'panels' | 'pages'>): ComicPage[] {
	return comic.pages ?? comic.panels.map(({ id }): ComicPage => emptyPage(id));
}

/** The comic's pages with the panel in each slot and on each side, numbered from 1. */
export function pagesOf(comic: Pick<Comic, 'panels' | 'pages'>): PlacedPage[] {
	const placed = new Map<string, PlacedPanel>(
		comic.panels.map((panel, index): [string, PlacedPanel] => [panel.id, { panel, index }]),
	);
	return storedPagesOf(comic).map((page, i) => ({
		number: i + 1,
		layout: page.layout,
		slots: page.slots.map((id) => (id === null ? null : (placed.get(id) ?? null))),
		side: page.side.flatMap((id) => {
			const found = placed.get(id);
			return found ? [found] : [];
		}),
	}));
}

/** The panel ids in the order the comic reads them: each page's slots, then its side. */
function panelOrderOf(pages: readonly ComicPage[]): string[] {
	return pages.flatMap((page) => [...page.slots.filter(isId), ...page.side]);
}

/**
 * Stores the pages and puts the comic's panels in page order, so a panel's number follows its
 * page. Panels that no page holds are left out: the caller only drops a panel from the pages.
 */
export function withPages(comic: Comic, pages: ComicPage[]): Comic {
	const byId = new Map(comic.panels.map((panel) => [panel.id, panel]));
	return {
		...comic,
		pages,
		panels: panelOrderOf(pages).flatMap((id) => byId.get(id) ?? []),
	};
}

/** The page in another layout: panels keep their order, and those that no longer fit go to the side. */
export function layoutPage(page: ComicPage, layout: PageLayout): ComicPage {
	const cells = PANELS_PER_LAYOUT[layout];
	return {
		layout,
		slots: Array.from({ length: cells }, (_, slot) => page.slots[slot] ?? null),
		side: [...page.slots.slice(cells).filter(isId), ...page.side],
	};
}

/** Clears the panel from its slot or takes it off the side; the other pages are kept as they are. */
export function removePanelIn(pages: readonly ComicPage[], panelId: string): ComicPage[] {
	return pages.map((page) => ({
		layout: page.layout,
		slots: page.slots.map((id) => (id === panelId ? null : id)),
		side: page.side.filter((id) => id !== panelId),
	}));
}

type Location = { kind: 'slot' | 'side'; page: number; index: number };

function locate(pages: readonly ComicPage[], panelId: string): Location | undefined {
	for (const [page, { slots, side }] of pages.entries()) {
		const slot = slots.indexOf(panelId);
		if (slot !== -1) {
			return { kind: 'slot', page, index: slot };
		}
		const onSide = side.indexOf(panelId);
		if (onSide !== -1) {
			return { kind: 'side', page, index: onSide };
		}
	}

	return undefined;
}

/** Clears the panel's place: its slot is left empty, or it leaves the side. */
function takeOut(pages: ComicPage[], from: Location): void {
	const source = pages[from.page];
	if (!source) {
		return;
	}
	if (from.kind === 'slot') {
		source.slots[from.index] = null;
	} else {
		source.side.splice(from.index, 1);
	}
}

/**
 * Moves the panel to the destination. A slot that holds another panel swaps: that panel takes
 * the place the moved one left (on the side, at the same position). The caller checks that the
 * panel and the destination exist.
 */
export function movePanelIn(
	pages: readonly ComicPage[],
	panelId: string,
	destination: PanelDestination,
): ComicPage[] {
	const next = copyPages(pages);
	const from = locate(next, panelId);
	const target = next[destination.page - 1];
	if (!from || !target) {
		return next;
	}

	if ('side' in destination) {
		if (from.kind === 'side' && from.page === destination.page - 1) {
			return next;
		}
		takeOut(next, from);
		target.side.push(panelId);
		return next;
	}

	const slot = destination.slot - 1;
	if (from.kind === 'slot' && from.page === destination.page - 1 && from.index === slot) {
		return next;
	}
	const displaced = target.slots[slot] ?? null;
	takeOut(next, from);
	target.slots[slot] = panelId;
	if (displaced !== null) {
		// The displaced panel takes the place the moved one left, so the order of the page holds.
		const source = next[from.page];
		if (from.kind === 'slot' && source) {
			source.slots[from.index] = displaced;
		} else if (source) {
			source.side.splice(from.index, 0, displaced);
		}
	}

	return next;
}

/** The nearest empty slot after (or before) `from` on the same page, if there is one. */
function nearestEmpty(slots: readonly (string | null)[], from: number, before: boolean) {
	const step = before ? -1 : 1;
	for (let slot = from + step; slot >= 0 && slot < slots.length; slot += step) {
		if (slots[slot] === null) {
			return slot;
		}
	}

	return undefined;
}

/**
 * Places a new panel next to its neighbour in the comic: in the nearest empty slot of the
 * neighbour's page, else on a new page after it (before it, when the new panel goes in front).
 * With no neighbour, the first empty slot takes it, else a new page is added at the end.
 */
export function insertPanelIn(
	pages: readonly ComicPage[],
	panelId: string,
	neighbour: { id: string; before: boolean } | undefined,
): ComicPage[] {
	const next = copyPages(pages);
	const at = neighbour ? locate(next, neighbour.id) : undefined;
	const page = at ? next[at.page] : undefined;

	if (!neighbour || !at || !page) {
		const empty = next.find((candidate) => candidate.slots.includes(null));
		if (empty) {
			empty.slots[empty.slots.indexOf(null)] = panelId;
		} else {
			next.push(emptyPage(panelId));
		}
		return next;
	}

	if (at.kind === 'slot') {
		const slot = nearestEmpty(page.slots, at.index, neighbour.before);
		if (slot !== undefined) {
			page.slots[slot] = panelId;
			return next;
		}
	}

	next.splice(neighbour.before ? at.page : at.page + 1, 0, emptyPage(panelId));
	return next;
}

/**
 * The pages before panels held their own slots (snapshot and export version 1): one layout per
 * page, and the panels fill the pages in order, as many as each layout has cells.
 */
const LegacyPageSchema = z.object({ layout: PageLayoutEnum });
const LegacyComicSchema = ComicSchema.extend({
	pages: z.optional(z.array(LegacyPageSchema)),
});

function legacyPagesOf(panels: readonly Panel[], layouts: readonly { layout: PageLayout }[]) {
	const pages: ComicPage[] = [];
	let start = 0;
	while (start < panels.length) {
		const layout = layouts[pages.length]?.layout ?? 'one';
		const cells = PANELS_PER_LAYOUT[layout];
		pages.push({
			layout,
			slots: Array.from({ length: cells }, (_, slot) => panels[start + slot]?.id ?? null),
			side: [],
		});
		start += cells;
	}

	return pages;
}

/**
 * A comic as stored or exported: today's shape, or the older one whose pages only name a
 * layout. The older one is read through the fill the app used then, so no data is lost.
 */
export const StoredComicSchema = z.union([
	ComicSchema,
	LegacyComicSchema.transform((comic): Comic => {
		const { pages, ...rest } = comic;
		return {
			...rest,
			...(pages && { pages: legacyPagesOf(comic.panels, pages) }),
		};
	}),
]);
