import { m } from '#lib/paraglide/messages.js';
import type { Page } from '@playwright/test';

export type NotificationSetup = {
	/** What `Notification.permission` reads at page load. */
	permission: 'default' | 'granted' | 'denied';
	/** What the user's answer is when the page asks (`requestPermission`). */
	answer?: 'granted' | 'denied';
};

export type StubState = {
	permission: string;
	requests: number;
	focusCalls: number;
	shown: { title: string; body: string }[];
};

/**
 * Replace `Notification` with a recording stub, so tests see what the page asks for and shows
 * without a real permission prompt. The stub is reinstalled by every full page load, so call
 * `setTabHidden` after the last navigation.
 */
export async function stubNotifications(page: Page, setup: NotificationSetup) {
	await page.addInitScript(({ permission, answer }) => {
		const state = {
			permission,
			hidden: false,
			requests: 0,
			focusCalls: 0,
			shown: [] as StubNotification[],
		};
		class StubNotification extends EventTarget {
			static get permission() {
				return state.permission;
			}
			static requestPermission(callback?: (value: string) => void) {
				state.requests += 1;
				if (state.permission === 'default') {
					state.permission = answer ?? 'granted';
				}
				callback?.(state.permission);
				return Promise.resolve(state.permission);
			}
			onclick: ((event: Event) => void) | null = null;
			title: string;
			body: string;
			constructor(title: string, options: { body?: string } = {}) {
				super();
				this.title = title;
				this.body = options.body ?? '';
				state.shown.push(this);
			}
			close() {}
		}
		Object.defineProperty(window, 'Notification', {
			value: StubNotification,
			configurable: true,
			writable: true,
		});
		Object.defineProperty(document, 'visibilityState', {
			get: () => (state.hidden ? 'hidden' : 'visible'),
			configurable: true,
		});
		Object.defineProperty(document, 'hidden', {
			get: () => state.hidden,
			configurable: true,
		});
		const focus = window.focus.bind(window);
		window.focus = () => {
			state.focusCalls += 1;
			focus();
		};
		Object.defineProperty(window, '__notificationStub', { value: state });
	}, setup);
}

/** A browser without the Notification API. */
export async function removeNotifications(page: Page) {
	await page.addInitScript(() => {
		Reflect.deleteProperty(window, 'Notification');
	});
}

/** Make the tab report `document.visibilityState` as hidden (or visible again). */
export async function setTabHidden(page: Page, hidden: boolean) {
	await page.evaluate((value) => {
		(window as unknown as { __notificationStub: { hidden: boolean } }).__notificationStub.hidden =
			value;
	}, hidden);
}

export function notificationState(page: Page): Promise<StubState> {
	return page.evaluate(() => {
		const stub = (
			window as unknown as {
				__notificationStub: Omit<StubState, 'shown'> & {
					shown: { title: string; body: string }[];
				};
			}
		).__notificationStub;
		return {
			permission: stub.permission,
			requests: stub.requests,
			focusCalls: stub.focusCalls,
			shown: stub.shown.map(({ title, body }) => ({ title, body })),
		};
	});
}

/** Click the n-th notification shown, as the user would in the operating system. */
export async function clickNotification(page: Page, index = 0) {
	await page.evaluate((position) => {
		const stub = (
			window as unknown as {
				__notificationStub: {
					shown: (EventTarget & { onclick: ((event: Event) => void) | null })[];
				};
			}
		).__notificationStub;
		const notification = stub.shown[position];
		const event = new Event('click', { cancelable: true });
		notification?.onclick?.(event);
		notification?.dispatchEvent(event);
	}, index);
}

type Params = Record<string, unknown>;
type Message = (params?: Params) => string;

export type NotifyKey =
	| 'notifyWhenDone'
	| 'notificationsBlocked'
	| 'notifyPanelNumber'
	| `notify${'Comic' | 'Cover' | 'PanelImage' | 'Panel' | 'Crop'}${'Ready' | 'Failed'}`;

/**
 * The ticket's copy. Looked up by name because the developer adds the messages (#92); until
 * then the fallback keeps failures at "not found" instead of a crash in the test.
 */
export function notifyCopy(key: NotifyKey, params?: Params): string {
	const message = (m as unknown as Record<string, Message | undefined>)[key];
	return message?.(params) ?? `missing message ${key}`;
}
