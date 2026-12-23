import type { Page } from '@playwright/test';
import type { Ctx } from '../../bdd';

export const ADDRESSES = { 'my library': '/', 'an unknown page': '/nothing/here' } as const;

/** Every script of the app's, which the page asks for but index.html doesn't hold. */
const APP_CODE = '**/assets/*.js';

/** Opens `address` with the app's code held back; `ctx.releaseCode` lets it through. */
export async function openWithoutCode(page: Page, ctx: Ctx, address = '/') {
	const released = new Promise<void>((resolve) => {
		ctx.releaseCode = resolve;
	});
	// A worker from an earlier step would serve the code it stored.
	await page.goto('/robots.txt');
	await page.evaluate(async () => {
		for (const worker of await navigator.serviceWorker.getRegistrations()) {
			await worker.unregister();
		}
	});
	await page.route(APP_CODE, async (route) => {
		await released;
		await route.continue();
	});
	await page.goto(address, { waitUntil: 'commit' });
	await page.locator('#startup').waitFor({ state: 'attached' });
}

/** The first frame's picture: the "T", and what becomes of it (#835). */
export const picture = (page: Page) => page.locator('#startup [data-letter="T"]');

/** Holds the first frame as it is `seconds` after it showed, by its animations' own clock. */
export async function holdAt(page: Page, seconds: number) {
	await page.evaluate((ms) => {
		for (const animation of document.getAnimations()) {
			animation.pause();
			animation.currentTime = ms;
		}
	}, seconds * 1000);
}
