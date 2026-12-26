// Browser notifications for AI work that finishes while the tab is hidden (REQ-92). The
// user opts in from the activity card; the browser's permission is the only state, so a
// granted permission keeps the switch on everywhere, and nothing here is stored.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';

/** What the card can offer: no switch, a note that they're blocked, or the switch. */
export const NotifyStateSchema = Schema.Literals(['unsupported', 'blocked', 'off', 'on']);
export type NotifyState = typeof NotifyStateSchema.Type;

const supported = () => typeof globalThis.Notification === 'function';

const STATES: Record<NotificationPermission, NotifyState> = {
	granted: 'on',
	denied: 'blocked',
	default: 'off',
};

const stateOf = (permission: NotificationPermission): NotifyState => STATES[permission];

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

/** Opens an address of the app in this tab, as a link would, without loading the page again. */
const open = (href: string) => {
	window.focus();
	history.pushState(null, '', href);
	window.dispatchEvent(new PopStateEvent('popstate'));
};

/**
 * Shows one notification when the tab is hidden and notifications are allowed; a visible tab
 * already shows the result (REQ-92-2). Clicking it brings the tab back to `href`, the page the
 * result belongs to (REQ-92-3). Never fails: a notification is a courtesy.
 */
export const notifyIfHidden = Effect.fnUntraced(function* (
	title: string,
	body: string,
	href?: string,
) {
	yield* Effect.sync(() => {
		if (supported() && Notification.permission === 'granted' && document.hidden) {
			const notification = new Notification(title, { body });
			if (href !== undefined) {
				notification.onclick = () => open(href);
			}
		}
	}).pipe(Effect.ignore);
});
