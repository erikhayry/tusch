// A comic's stored pages kept in step when a panel is added or deleted, as v1 did (REQ-593-9,
// REQ-593-10, REQ-496-4). A comic without stored pages has every panel on a page of its own and
// keeps no pages, which reads the same.
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import {
	type Comic,
	type ComicPage,
	type PageLayout,
	PANELS_PER_LAYOUT,
} from '#lib/types/comic.ts';

const isId = (id: string | null): id is string => id !== null;

/** The panel ids in the order the comic reads them: each page's slots, then its side. */
const panelOrderOf = (pages: ReadonlyArray<ComicPage>) =>
	pages.flatMap((page) => [...page.slots.filter(isId), ...page.side]);

/** Stores the pages and puts the panels in page order, so a panel's number follows its page. */
export const withPages = (comic: Comic, pages: ReadonlyArray<ComicPage>): Comic => {
	const byId = new Map(comic.panels.map((panel) => [panel.id, panel]));
	return { ...comic, pages, panels: panelOrderOf(pages).flatMap((id) => byId.get(id) ?? []) };
};

/** Clears the panel's slot, which stays empty, or takes it off the side. */
export const removePanelIn = (pages: ReadonlyArray<ComicPage>, panelId: string) =>
	pages.map((page): ComicPage => ({
		layout: page.layout,
		slots: page.slots.map((id) => (id === panelId ? null : id)),
		side: page.side.filter((id) => id !== panelId),
	}));

const pageOf = (panelId: string): ComicPage => ({ layout: 'one', slots: [panelId], side: [] });

/** The nearest empty slot from `from`, going back when the new panel goes in front. */
const nearestEmpty = (slots: ReadonlyArray<string | null>, from: number, before: boolean) => {
	const step = before ? -1 : 1;
	for (let slot = from + step; slot >= 0 && slot < slots.length; slot += step) {
		if (slots[slot] === null) {
			return slot;
		}
	}
	return undefined;
};

/** The panel a new one at `index` goes next to: the one before it, or the first. */
export const neighbourOf = (comic: Comic, index: number) => {
	const before = index === 0;
	const id = comic.panels[before ? 0 : index - 1]?.id;
	return id === undefined ? undefined : { id, before };
};

/**
 * Places a new panel next to its neighbour: in the nearest empty slot of the neighbour's page,
 * else on a new page after it (before it, when the new panel goes in front). With no
 * neighbour, the first empty slot takes it, else a new page at the end.
 */
export const insertPanelIn = (
	pages: ReadonlyArray<ComicPage>,
	panelId: string,
	neighbour: { readonly id: string; readonly before: boolean } | undefined,
): ReadonlyArray<ComicPage> => {
	const at = neighbour
		? pages.findIndex(
				({ slots, side }) => slots.includes(neighbour.id) || side.includes(neighbour.id),
			)
		: -1;
	const page = pages[at];
	if (!neighbour || !page) {
		const empty = pages.findIndex(({ slots }) => slots.includes(null));
		return empty === -1
			? [...pages, pageOf(panelId)]
			: pages.map((each, index) =>
					index === empty
						? {
								...each,
								slots: each.slots.map((id, slot) =>
									slot === each.slots.indexOf(null) ? panelId : id,
								),
							}
						: each,
				);
	}
	const inSlot = page.slots.indexOf(neighbour.id);
	const slot = inSlot === -1 ? undefined : nearestEmpty(page.slots, inSlot, neighbour.before);
	if (slot !== undefined) {
		return pages.map((each, index) =>
			index === at
				? { ...each, slots: each.slots.map((id, s) => (s === slot ? panelId : id)) }
				: each,
		);
	}
	const where = neighbour.before ? at : at + 1;
	return [...pages.slice(0, where), pageOf(panelId), ...pages.slice(where)];
};

/**
 * Puts a new panel in an empty slot it was added in (page mode's "Add panel here"). None when
 * that slot isn't there or isn't empty, so the caller places it as usual.
 */
export const fillSlotIn = (
	pages: ReadonlyArray<ComicPage>,
	panelId: string,
	{ page, slot }: PanelPlace,
): ReadonlyArray<ComicPage> | undefined =>
	slot === null || pages[page]?.slots[slot] !== null
		? undefined
		: pages.map((each, at) =>
				at === page
					? { ...each, slots: each.slots.map((id, s) => (s === slot ? panelId : id)) }
					: each,
			);

/**
 * Where in the comic's panels a new one in `place` goes: after the last panel the pages show
 * before that slot, so its number follows reading order; first when none comes before it.
 */
export const indexAt = (comic: Comic, { page, slot }: PanelPlace): number => {
	const before = pagesOf(comic).flatMap((each, at) =>
		at < page ? each.slots : at === page ? each.slots.slice(0, slot ?? each.slots.length) : [],
	);
	const indices = before.flatMap((id) => {
		const index = comic.panels.findIndex((panel) => panel.id === id);
		return index === -1 ? [] : [index];
	});
	return indices.length === 0 ? 0 : Math.max(...indices) + 1;
};

/** A comic's pages: the stored ones, or one panel per page before any were stored (REQ-496-1). */
export const pagesOf = (comic: Comic): ReadonlyArray<ComicPage> =>
	comic.pages ?? comic.panels.map(({ id }) => pageOf(id));

/** Where the panel is on the pages, if it is on any. */
export const placeOf = (
	pages: ReadonlyArray<ComicPage>,
	panelId: string,
): PanelPlace | undefined => {
	for (const [page, { slots, side }] of pages.entries()) {
		const slot = slots.indexOf(panelId);
		if (slot !== -1) {
			return { page, slot };
		}
		if (side.includes(panelId)) {
			return { page, slot: null };
		}
	}
	return undefined;
};

/** Whether `place` names a slot or a tray the pages have. */
const isPlaceIn = (pages: ReadonlyArray<ComicPage>, { page, slot }: PanelPlace) => {
	const target = pages[page];
	return target !== undefined && (slot === null || (slot >= 0 && slot < target.slots.length));
};

/**
 * Moves a panel (REQ-593-3 … REQ-593-6). Into an empty slot, its old slot is left empty; into
 * a full slot, the panel there takes its old place, so the two swap; into a tray, it leaves its
 * page and waits on that page's side. None when the panel or the place isn't there.
 */
export const movePanelIn = (
	pages: ReadonlyArray<ComicPage>,
	panelId: string,
	to: PanelPlace,
): ReadonlyArray<ComicPage> | undefined => {
	const from = placeOf(pages, panelId);
	if (from === undefined || !isPlaceIn(pages, to)) {
		return undefined;
	}
	if (from.page === to.page && from.slot === to.slot) {
		return pages;
	}
	const next = pages.map((page) => ({ ...page, slots: [...page.slots], side: [...page.side] }));
	const occupant = to.slot === null ? null : (next[to.page]?.slots[to.slot] ?? null);
	const source = next[from.page];
	const target = next[to.page];
	if (!source || !target) {
		return undefined;
	}
	// The panel leaves its place, and the one it swaps with takes it.
	if (from.slot === null) {
		const at = source.side.indexOf(panelId);
		source.side.splice(at, 1, ...(occupant === null ? [] : [occupant]));
	} else {
		source.slots[from.slot] = occupant;
	}
	if (to.slot === null) {
		target.side.push(panelId);
	} else {
		target.slots[to.slot] = panelId;
	}
	return next;
};

/** An empty page at the end, with one slot (REQ-593-7). */
export const addPageIn = (pages: ReadonlyArray<ComicPage>): ReadonlyArray<ComicPage> => [
	...pages,
	{ layout: 'one', slots: [null], side: [] },
];

/** Whether a page holds nothing, in its slots or its tray: only such a page can be deleted. */
export const isEmptyPage = ({ slots, side }: ComicPage) =>
	side.length === 0 && slots.every((id) => id === null);

/** The pages without page `index`; none when it isn't there or holds a panel (REQ-593-8). */
export const deletePageIn = (
	pages: ReadonlyArray<ComicPage>,
	index: number,
): ReadonlyArray<ComicPage> | undefined => {
	const page = pages[index];
	return page === undefined || !isEmptyPage(page)
		? undefined
		: pages.filter((_, at) => at !== index);
};

/**
 * The page in another layout (REQ-496-2, REQ-593-1): its panels keep their order, extra slots
 * are left empty, and the panels that no longer fit go to its tray, in front of those there.
 */
export const layoutPage = (page: ComicPage, layout: PageLayout): ComicPage => {
	const cells = PANELS_PER_LAYOUT[layout];
	return {
		layout,
		slots: Array.from({ length: cells }, (_, slot) => page.slots[slot] ?? null),
		side: [...page.slots.slice(cells).filter(isId), ...page.side],
	};
};

/** The pages with page `index` in `layout`; none when the page isn't there. */
export const layoutPageIn = (
	pages: ReadonlyArray<ComicPage>,
	index: number,
	layout: PageLayout,
): ReadonlyArray<ComicPage> | undefined =>
	pages[index] === undefined
		? undefined
		: pages.map((page, at) => (at === index ? layoutPage(page, layout) : page));
