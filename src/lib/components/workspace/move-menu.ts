// "Move" for a panel: every page's slots and trays but the panel's own place (REQ-593-3 …
// REQ-593-6), or in a Panels comic every place in its order and "Not in comic" (#896). The
// storyboard and the canvas both offer it.
import { Schema } from 'effect';
import type { Html } from 'effect/ui/html';
import { Menu } from 'effect/ui/kit';
import { pagesOf, placeOf } from '#lib/features/comics/client/comic-pages.ts';
import {
	type PanelMove,
	type PanelPlace,
	PanelPlaceSchema,
} from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, type ComicPage, isPanelsComic } from '#lib/types/comic.ts';

const ORDER = 'order:';

/** The panels in the comic, in the order it reads them. */
const orderOf = (pages: ReadonlyArray<ComicPage>) =>
	pages.flatMap(({ slots }) => slots.flatMap((id) => (id === null ? [] : [id])));

/**
 * What dropping a panel on `place` does. One "Not in comic" area, as the canvas and a Panels
 * comic have, is the panel's own page's tray; the Pages list has a tray per page. In a Panels
 * comic a slot is the place of the panel in it, which the dropped panel takes (#896). None
 * when that changes nothing.
 */
export const moveOf = (
	comic: Comic,
	panelId: string,
	place: PanelPlace,
	oneOutArea = isPanelsComic(comic),
): PanelMove | undefined => {
	const pages = pagesOf(comic);
	const here = placeOf(pages, panelId);
	if (here === undefined) {
		return undefined;
	}
	const to = place.slot === null && oneOutArea ? { page: here.page, slot: null } : place;
	if (here.page === to.page && here.slot === to.slot) {
		return undefined;
	}
	if (!isPanelsComic(comic) || to.slot === null) {
		return { _tag: 'Place', to };
	}
	const occupant = pages[to.page]?.slots[to.slot];
	const index = occupant ? orderOf(pages).indexOf(occupant) : -1;
	return index === -1 ? undefined : { _tag: 'Order', index };
};

/** The move a menu item's value names, if it is one. */
export const moveFrom = (value: string): PanelMove | undefined => {
	if (value.startsWith(ORDER)) {
		const index = Number(value.slice(ORDER.length));
		return Number.isInteger(index) && index >= 0 ? { _tag: 'Order', index } : undefined;
	}
	const to = placeFrom(value);
	return to === undefined ? undefined : { _tag: 'Place', to };
};

/** A place as a menu item's value: `2:0` is page 3's first slot, `2:tray` its tray. */
const placeValue = ({ page, slot }: PanelPlace) => `${page}:${slot ?? 'tray'}`;

/** The place a menu item's value names, if it is one. */
const placeFrom = (value: string): PanelPlace | undefined => {
	const [page, slot] = value.split(':');
	const decoded = Schema.decodeUnknownOption(PanelPlaceSchema)({
		page: Number(page),
		slot: slot === 'tray' ? null : Number(slot),
	});
	return decoded._tag === 'Some' ? decoded.value : undefined;
};

/** "Page 1, slot 2" or "Page 1, not in comic", counted from 1. */
const placeLabel = ({ page, slot }: PanelPlace) =>
	slot === null ? m.placeTray({ page: page + 1 }) : m.placeSlot({ page: page + 1, slot: slot + 1 });

/** Every slot and tray of the pages, in order. */
const placesOf = (pages: ReadonlyArray<ComicPage>): ReadonlyArray<PanelPlace> =>
	pages.flatMap((page, at) => [
		...page.slots.map((_, slot) => ({ page: at, slot })),
		{ page: at, slot: null },
	]);

/** The menu's parts, each styled by the module of whoever draws it. */
export type MoveMenuClasses = {
	readonly root: string;
	readonly trigger: string;
	readonly positioner: string;
	readonly popup: string;
	readonly item: string;
};

/**
 * A Kit menu behind one button, whose items each send their value: "Move" on a panel, and
 * "Move a panel here" on page mode's empty slot.
 */
export const pickMenu = <M>(
	h: Html.H<M>,
	options: {
		readonly key: string;
		/** The button's name; it holds its visible text (WCAG 2.5.3). */
		readonly label: string;
		readonly text: string;
		readonly open: boolean;
		readonly items: ReadonlyArray<{ readonly value: string; readonly label: string }>;
		readonly classes: MoveMenuClasses;
		readonly onOpen: () => M;
		readonly onClose: () => M;
		readonly onPick: (value: string) => M;
	},
) => {
	const { items, classes } = options;
	return Menu(h, {
		key: options.key,
		props: { open: options.open, items },
		onEmit: {
			RequestedOpen: options.onOpen,
			RequestedClose: options.onClose,
			Picked: ({ value }) => options.onPick(value),
			Highlighted: () => undefined,
			RequestedQuery: () => undefined,
			Settled: () => undefined,
		},
		view: (parts) =>
			h.div.class(classes.root).children(
				parts
					.trigger({ element: h.button.class(classes.trigger) })
					.attr('aria-label', options.label)
					.children(options.text),
				parts
					.positioner(h.div.class(classes.positioner))
					.children(
						parts
							.popup(h.div.class(classes.popup))
							.children(
								items.map(({ value, label }) =>
									parts.item({ element: h.div.class(classes.item), value }).children(label),
								),
							),
					),
			),
	});
};

/**
 * A Panels comic's places (#896): each place in its order but the panel's own, then "Not in
 * comic" while it is in the comic. A panel out of it may go anywhere, after the last too.
 */
const orderItems = (pages: ReadonlyArray<ComicPage>, panelId: string, here: PanelPlace) => {
	const order = orderOf(pages);
	const own = order.indexOf(panelId);
	const count = own === -1 ? order.length + 1 : order.length;
	return [
		...Array.from({ length: count }, (_, index) => index)
			.filter((index) => index !== own)
			.map((index) => ({
				value: `${ORDER}${index}`,
				label: m.placeInOrder({ number: index + 1 }),
			})),
		...(here.slot === null
			? []
			: [{ value: placeValue({ page: here.page, slot: null }), label: m.notInComic() }]),
	];
};

export const moveMenu = <M>(
	h: Html.H<M>,
	options: {
		readonly comic: Comic;
		readonly panelId: string;
		/** The panel's number, or null for one out of the comic, which has none (#798). */
		readonly number: number | null;
		readonly open: boolean;
		readonly classes: MoveMenuClasses;
		readonly onOpen: () => M;
		readonly onClose: () => M;
		readonly onPick: (value: string) => M;
	},
) => {
	const { comic, panelId, number, open } = options;
	const pages = pagesOf(comic);
	// Only the open menu lists its places: every closed menu holding every slot and tray made
	// the storyboard redraw panels × places items on each change.
	const here = open ? placeOf(pages, panelId) : undefined;
	const places = (from: NonNullable<typeof here>) =>
		isPanelsComic(comic)
			? orderItems(pages, panelId, from)
			: placesOf(pages)
					.filter((place) => from.page !== place.page || from.slot !== place.slot)
					.map((place) => ({ value: placeValue(place), label: placeLabel(place) }));
	const items = here === undefined ? [] : places(here);
	return pickMenu(h, {
		key: `move-${panelId}`,
		label: number === null ? m.moveThisPanelTo() : m.movePanelTo({ number }),
		text: m.move(),
		open,
		items,
		classes: options.classes,
		onOpen: options.onOpen,
		onClose: options.onClose,
		onPick: options.onPick,
	});
};
