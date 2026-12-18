import type { Html } from 'effect/ui/html';
import { AlertDialog } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import styles from './confirm-dialog.module.css';

/**
 * Asks before a removal (docs/rules/forms.md, "Loading and errors"): a Kit AlertDialog whose
 * confirm button repeats the action, never "OK". Focus starts on Cancel, so Enter alone
 * removes nothing; Cancel, Escape and a press outside all close it.
 */
export const confirmDialog = <M>(
	h: Html.H<M>,
	options: {
		readonly open: boolean;
		readonly title: string;
		readonly description: string;
		readonly confirm: string;
		readonly onCancel: () => M;
		readonly onConfirm: M;
		/** A choice between Cancel and the removal, such as "Save layout" when leaving. */
		readonly other?: { readonly label: string; readonly onPick: M };
	},
) =>
	AlertDialog(h, {
		props: { open: options.open },
		onEmit: {
			RequestedOpen: () => undefined,
			RequestedClose: options.onCancel,
			Settled: () => undefined,
		},
		// A closed dialog has no portal, so the view always has its wrapper.
		view: (parts) =>
			h.div.children(
				parts
					.portal(h.div)
					?.children(
						parts.backdrop(h.div.class(styles.backdrop)),
						parts
							.popup(h.div.class(styles.dialog))
							.children(
								parts.title(h.h2.class(styles.title)).children(options.title),
								parts.description(h.p).children(options.description),
								h.div
									.class(styles.actions)
									.children(
										parts
											.initialFocus(parts.close(h.button.class(styles.button)))
											.children(m.cancel()),
										options.other
											? h.button
													.class(styles.button)
													.attr('type', 'button')
													.on('click', options.other.onPick)
													.children(options.other.label)
											: null,
										h.button
											.class(styles.danger)
											.attr('type', 'button')
											.on('click', options.onConfirm)
											.children(options.confirm),
									),
							),
					),
			),
	});
