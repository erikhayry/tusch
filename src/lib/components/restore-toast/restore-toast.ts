// The short toast that offers "Restore previous" after a replacement (docs/v2/ux-proposal.md,
// "Undo model"). The same action stays on the stage, so nothing depends on the toast.
import { Effect, Schema } from 'effect';
import { Command, type View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Toaster, ToasterRelay, ToastProvider } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import styles from './restore-toast.module.css';
import kit from '../kit/controls.module.css';
import toastStyles from '../kit/toast.module.css';

/** One offer at a time: a newer one takes its place. */
const OFFER = 'restore-previous';

/** Shows the offer with `title`, or takes it away when `title` is `null`. */
export class OfferRestore extends Command.Service<OfferRestore>()('tusch/OfferRestore', {
	args: { title: Schema.NullOr(Schema.String) },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const toaster = yield* Toaster;
			return ({ title }) =>
				title === null ? toaster.close(OFFER) : toaster.add({ id: OFFER, title });
		}),
	);
}

/** `body` with the offer over it, in the corner of the screen. */
export const withRestoreToast = <M, R>(
	h: Html.H<M>,
	options: {
		readonly body: View.Input<M, R>;
		readonly onRestore: M;
		readonly onDismissed: () => M;
	},
) =>
	ToastProvider(h, {
		props: { timeout: 8000 },
		onEmit: { Dismissed: options.onDismissed },
		view: (parts) =>
			h.div.class(styles.host).children(
				ToasterRelay(h, {}),
				options.body,
				parts.viewport(h.div.class(styles.viewport).attr('aria-label', m.notifications())).children(
					parts.toasts.map((toast) =>
						parts.root({ element: h.div.class(toastStyles.toast), toast }).children(
							parts.title({ element: h.p, toast }).children(toast.title),
							parts
								.action({ element: h.button.class(kit.button), toast })
								.on('click', options.onRestore)
								.children(m.restorePrevious()),
							parts.close({ element: h.button.class(kit.button), toast }).children(m.close()),
						),
					),
				),
			),
	});
