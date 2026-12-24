// The Share and export menu (docs/v2/ux-proposal.md, "Share and export menu"): one menu for
// the ways a comic leaves Tusch, each with its note, and the privacy line. The Reader and the
// workspace each keep whether it is open and run what is picked.
import { Schema } from 'effect';
import type { Html } from 'effect/ui/html';
import { Menu } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import styles from './share-menu.module.css';
import kit from '../kit/controls.module.css';
import surface from '../kit/surfaces.module.css';

/** What the menu can do: the .html file, the print dialog, and the .json backup. */
const ShareActionSchema = Schema.Literals(['file', 'print', 'backup']);
export type ShareAction = typeof ShareActionSchema.Type;

/** The picked item's value as an action, or none for a value the menu never offers. */
export const shareActionOf = Schema.decodeUnknownOption(ShareActionSchema);

const LABELS = {
	file: () => ({ label: m.downloadFile(), note: m.downloadFileNote() }),
	print: () => ({ label: m.printOrSavePdf(), note: m.printNote() }),
	backup: () => ({ label: m.backUpComic(), note: m.backUpComicNote() }),
} satisfies Record<ShareAction, () => { label: string; note: string }>;

export const shareMenu = <M>(
	h: Html.H<M>,
	options: {
		readonly key: string;
		readonly open: boolean;
		readonly actions: ReadonlyArray<ShareAction>;
		/** The trigger's words, and its class, so it matches its neighbours. */
		readonly trigger: string;
		readonly triggerClass: string;
		readonly onOpen: () => M;
		readonly onClose: () => M;
		readonly onPick: (value: string) => M;
		/** Items of the menu's owner after the privacy line, such as a phone editor's Settings. */
		readonly extras?: ReadonlyArray<{ readonly value: string; readonly label: string }>;
	},
) => {
	// Built per draw, so the labels follow the language.
	const items = options.actions.map((value) => ({ value, ...LABELS[value]() }));
	const extras = options.extras ?? [];
	return Menu(h, {
		key: options.key,
		props: { open: options.open, items: [...items, ...extras] },
		onEmit: {
			RequestedOpen: options.onOpen,
			RequestedClose: options.onClose,
			Picked: ({ value }) => options.onPick(value),
			Highlighted: () => undefined,
			RequestedQuery: () => undefined,
			Settled: () => undefined,
		},
		view: (parts) =>
			h.div.class(styles.menu).children(
				parts.trigger({ element: h.button.class(options.triggerClass) }).children(options.trigger),
				parts.positioner(h.div.class(styles.positioner)).children(
					parts.popup(h.div.class(surface.popup)).children(
						...items.map(({ value, label, note }) =>
							parts
								.item({ element: h.div.class(kit.item), value })
								.children(
									h.span.class(styles.itemLabel).children(label),
									h.span.class(styles.itemNote).children(note),
								),
						),
						// Local-first as a reason to trust it: nothing leaves until you take it out.
						h.p.class(styles.privacy).children(m.downloadPrivacy()),
						...extras.map(({ value, label }) =>
							parts.item({ element: h.div.class(kit.item), value }).children(label),
						),
					),
				),
			),
	});
};
