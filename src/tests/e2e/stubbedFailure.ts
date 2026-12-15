import type { Page } from '@playwright/test';
import type { Ctx } from './bdd';

/** What the stubbed failure says; the dialog must show it (REQ-447-1). */
export const FAILURE_MESSAGE = 'The AI provider is unavailable right now';

/** SvelteKit's serialised action failure, `{ code, message }` as a devalue string. */
export const FAILURE_RESULT = {
	contentType: 'application/json',
	body: JSON.stringify({
		type: 'failure',
		status: 502,
		data: JSON.stringify([{ code: 1, message: 2 }, 'upstream_error', FAILURE_MESSAGE]),
	}),
};

/**
 * Answer the action's requests with an action failure, as the server does for a provider
 * error: the first `failTimes` of them (all, by default). With `holdRest`, later requests
 * wait for `release()`, so the dialog the retry opens stays up to be looked at.
 */
export async function failRequests(
	page: Page,
	ctx: Ctx,
	url: RegExp,
	{ failTimes = Infinity, holdRest = false } = {},
) {
	const failed = { bodies: [] as string[], message: FAILURE_MESSAGE };
	ctx.failed = failed;
	let release: () => void = () => {};
	const released = new Promise<void>((resolve) => {
		release = resolve;
	});
	ctx.release = release;
	await page.route(url, async (route) => {
		failed.bodies.push(route.request().postData() ?? '');
		if (failed.bodies.length <= failTimes) {
			await route.fulfill(FAILURE_RESULT);
			return;
		}
		if (holdRest) {
			await released;
		}
		await route.continue();
	});
}
