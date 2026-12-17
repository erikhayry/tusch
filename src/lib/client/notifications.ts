// Browser notifications for AI work that finishes while the tab is hidden (REQ-92). The
// user opts in from the activity card; the browser's permission is the only state, so a
// granted permission keeps the switch on everywhere, and nothing here is stored.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';

/** What the card can offer: no switch, a note that they're blocked, or the switch. */
export const NotifyStateSchema = Schema.Literals(['unsupported', 'blocked', 'off', 'on']);
export type NotifyState = typeof NotifyStateSchema.Type;

const supported = () => typeof globalThis.Notification === 'function';

const stateOf = (permission: NotificationPermission): NotifyState =>
	permission === 'granted' ? 'on' : permission === 'denied' ? 'blocked' : 'off';

const currentState = Effect.sync((): NotifyState =>
	supported() ? stateOf(Notification.permission) : 'unsupported',
);

/** Reads what the browser allows, without asking. */
export class ReadNotifyState extends Command.Service<ReadNotifyState>()(
	'tusch/notifications/ReadNotifyState',
	{ args: {}, success: NotifyStateSchema },
) {
	static readonly layer = this.toLayer(Effect.succeed(() => currentState));
}

/** Asks the browser once; its answer is the new state. */
export class RequestNotify extends Command.Service<RequestNotify>()(
	'tusch/notifications/RequestNotify',
	{ args: {}, success: NotifyStateSchema },
) {
	static readonly layer = this.toLayer(
		Effect.succeed(() =>
			supported()
				? Effect.promise(() => Notification.requestPermission()).pipe(Effect.map(stateOf))
				: Effect.succeed<NotifyState>('unsupported'),
		),
	);
}

/**
 * Shows one notification when the tab is hidden and notifications are allowed; a visible tab
 * already shows the result (REQ-92-2). Never fails: a notification is a courtesy.
 */
export const notifyIfHidden = Effect.fnUntraced(function* (title: string, body: string) {
	yield* Effect.sync(() => {
		if (supported() && Notification.permission === 'granted' && document.hidden) {
			new Notification(title, { body });
		}
	}).pipe(Effect.ignore);
});
