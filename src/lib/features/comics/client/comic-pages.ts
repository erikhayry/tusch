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

/**
 * The panel ids in the order the comic reads them: every page's slots, then the panels out of
 * the comic, page by page. Only the panels in the comic have a number, and those left close the
 * gap when one is taken out (#798, Decision 2).
 */
const panelOrderOf = (pages: ReadonlyArray<ComicPage>) => [
	...pages.flatMap((page) => page.slots.filter(isId)),
	...pages.flatMap((page) => page.side),
];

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
	/** A Panels comic gives each new panel a page of its own, next to its neighbour (#896). */
	ownPage = false,
): ReadonlyArray<ComicPage> => {
	const at = neighbour
		? pages.findIndex(
				({ slots, side }) => slots.includes(neighbour.id) || side.includes(neighbour.id),
			)
		: -1;
	const page = pages[at];
	if (ownPage) {
		const beside = neighbour?.before ? at : at + 1;
		const where = page === undefined ? pages.length : beside;
		return [...pages.slice(0, where), pageOf(panelId), ...pages.slice(where)];
	}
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
	const before = pagesOf(comic).flatMap((each, at) => {
		if (at < page) {
			return each.slots;
		}
		return at === page ? each.slots.slice(0, slot ?? each.slots.length) : [];
	});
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

/**
 * Puts a panel at `index` in the order the comic reads, as a Panels comic moves one (#896). The
 * panels in the comic keep filling the slots they fill, in the new order, so every page and
 * layout stays as it is. A panel out of the comic comes in on a page of its own, where it goes.
 * None when the panel or the index isn't there.
 */
export const movePanelInOrder = (
	pages: ReadonlyArray<ComicPage>,
	panelId: string,
	index: number,
): ReadonlyArray<ComicPage> | undefined => {
	const order = pages.flatMap(({ slots }) => slots.filter(isId));
	const from = placeOf(pages, panelId);
	const count = order.length + (from?.slot === null ? 1 : 0);
	if (from === undefined || !Number.isInteger(index) || index < 0 || index >= count) {
		return undefined;
	}
	// Out of the comic: on a page of its own, before the page of the panel now at `index`.
	const shaped =
		from.slot === null
			? (() => {
					const left = removePanelIn(pages, panelId);
					const next = order[index];
					const at =
						next === undefined ? left.length : left.findIndex(({ slots }) => slots.includes(next));
					return [...left.slice(0, at), pageOf(panelId), ...left.slice(at)];
				})()
			: pages;
	const rest = shaped.flatMap(({ slots }) => slots.filter(isId)).filter((id) => id !== panelId);
	const reordered = [...rest.slice(0, index), panelId, ...rest.slice(index)];
	let next = 0;
	return shaped.map((page) => ({
		...page,
		slots: page.slots.map((id) => (id === null ? null : (reordered[next++] ?? null))),
	}));
};

/** An empty page at the end, with one slot (REQ-593-7). */
export const addPageIn = (pages: ReadonlyArray<ComicPage>): ReadonlyArray<ComicPage> => [
	...pages,
	{ layout: 'one', slots: [null], side: [] },
];

/** Whether the panel is in the comic, on a page's slot, rather than kept out of it. */
export const isInComic = (comic: Comic, panelId: string) =>
	comic.pages === undefined || comic.pages.some(({ slots }) => slots.includes(panelId));

/**
 * Puts a panel kept out of the comic back in (#798): into its own page's first empty slot, or
 * else on a new page of one panel right after it. None when it isn't kept out.
 */
export const putBackIn = (
	pages: ReadonlyArray<ComicPage>,
	panelId: string,
): ReadonlyArray<ComicPage> | undefined => {
	const from = placeOf(pages, panelId);
	const page = from === undefined ? undefined : pages[from.page];
	if (from === undefined || from.slot !== null || page === undefined) {
		return undefined;
	}
	const empty = page.slots.indexOf(null);
	if (empty !== -1) {
		return movePanelIn(pages, panelId, { page: from.page, slot: empty });
	}
	const left = pages.map((each, at) =>
		at === from.page ? { ...each, side: each.side.filter((id) => id !== panelId) } : each,
	);
	return [...left.slice(0, from.page + 1), pageOf(panelId), ...left.slice(from.page + 1)];
};

/**
 * Whether a page shows no panel: only such a page can be deleted (REQ-593-8). Panels out of the
 * comic are kept in a page's tray, but readers and the canvas never show them there (#798).
 */
export const isEmptyPage = ({ slots }: ComicPage) => slots.every((id) => id === null);

/**
 * The pages without page `index` (REQ-593-8); none when it isn't there or shows a panel. The
 * panels kept out of the comic in its tray stay out, in the tray of the page before it, or else
 * the one after; with no other page, it can't go.
 */
export const deletePageIn = (
	pages: ReadonlyArray<ComicPage>,
	index: number,
): ReadonlyArray<ComicPage> | undefined => {
	const page = pages[index];
	if (page === undefined || !isEmptyPage(page)) {
		return undefined;
	}
	const beside = index > 0 ? index - 1 : index + 1;
	const heir = page.side.length === 0 ? undefined : beside;
	if (heir !== undefined && pages[heir] === undefined) {
		return undefined;
	}
	return pages.flatMap((each, at) => {
		if (at === index) {
			return [];
		}
		return at === heir ? [{ ...each, side: [...each.side, ...page.side] }] : [each];
	});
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
