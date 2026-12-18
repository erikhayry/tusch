import type { APIRequestContext } from '@playwright/test';

/** `scripts/sentry-stub.mjs` receives what the app's server would send to Sentry. */
export const SENTRY_STUB_PORT = 4174;
/** A second preview server of the same build, with a DSN that points at the stub. */
export const SENTRY_APP_PORT = 4175;
export const SENTRY_DSN = `http://public@localhost:${SENTRY_STUB_PORT}/1`;

const EVENTS_URL = `http://localhost:${SENTRY_STUB_PORT}/events`;

/** The events the server reported, as Sentry would get them. */
export async function serverEvents(request: APIRequestContext): Promise<unknown[]> {
	const events = (await (await request.get(EVENTS_URL)).json()) as { platform?: string }[];
	return events.filter((event) => event.platform === 'node');
}

export async function clearSentryEvents(request: APIRequestContext) {
	await request.delete(EVENTS_URL);
}
