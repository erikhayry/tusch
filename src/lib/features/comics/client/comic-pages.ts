// A comic's stored pages kept in step when a panel is added or deleted, as v1 did (REQ-593-9,
// REQ-593-10, REQ-496-4). A comic without stored pages has every panel on a page of its own and
// keeps no pages, which reads the same.
import type { Comic, ComicPage } from '#lib/types/comic.ts';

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
