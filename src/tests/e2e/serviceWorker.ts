import { expect, type Page } from '@playwright/test';
import { gotoHydrated } from './gotoHydrated';

/**
 * Visits `url` online and waits until the service worker has installed (so the app is
 * cached), activated and controls the page. Going offline before this is a race: the
 * worker may still be fetching the build, or not yet answer the reload.
 */
export async function visitWithServiceWorker(page: Page, url = '/'): Promise<void> {
	await gotoHydrated(page, url);
	// `ready` never resolves without a registration: poll first, so a missing worker fails clearly.
	await expect
		.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())))
		.toBe(true);
	await page.evaluate(() => navigator.serviceWorker.ready);
	// A page is only controlled when it loads after the worker activated.
	await gotoHydrated(page, url);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

/** The names of the caches on the origin. */
export function cacheNames(page: Page): Promise<string[]> {
	return page.evaluate(() => caches.keys());
}
