// "Move" for a panel: every page's slots and trays but the panel's own place (REQ-593-3 …
// REQ-593-6). The storyboard and page mode both offer it.
import { Schema } from 'effect';
import type { Html } from 'effect/ui/html';
import { Menu } from 'effect/ui/kit';
import { placeOf } from '#lib/features/comics/client/comic-pages.ts';
import { type PanelPlace, PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import type { ComicPage } from '#lib/types/comic.ts';

/** A place as a menu item's value: `2:0` is page 3's first slot, `2:tray` its tray. */
const placeValue = ({ page, slot }: PanelPlace) => `${page}:${slot ?? 'tray'}`;

/** The place a menu item's value names, if it is one. */
export const placeFrom = (value: string): PanelPlace | undefined => {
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

export const moveMenu = <M>(
	h: Html.H<M>,
	options: {
		readonly pages: ReadonlyArray<ComicPage>;
		readonly panelId: string;
		readonly number: number;
		readonly open: boolean;
		readonly classes: MoveMenuClasses;
		readonly onOpen: () => M;
		readonly onClose: () => M;
		readonly onPick: (value: string) => M;
	},
) => {
	const { pages, panelId, number, open } = options;
	// Only the open menu lists its places: every closed menu holding every slot and tray made
	// the storyboard redraw panels × places items on each change.
	const here = open ? placeOf(pages, panelId) : undefined;
	const items = open
		? placesOf(pages)
				.filter((place) => here?.page !== place.page || here.slot !== place.slot)
				.map((place) => ({ value: placeValue(place), label: placeLabel(place) }))
		: [];
	return pickMenu(h, {
		key: `move-${panelId}`,
		label: m.movePanelTo({ number }),
		text: m.move(),
		open,
		items,
		classes: options.classes,
		onOpen: options.onOpen,
		onClose: options.onClose,
		onPick: options.onPick,
	});
};
