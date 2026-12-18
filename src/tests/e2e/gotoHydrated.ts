import type { Page } from '@playwright/test';

/** Opens `url` and waits until the app is interactive (`<html data-hydrated>`). */
export async function gotoHydrated(page: Page, url: string) {
	await page.goto(url);
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
}
