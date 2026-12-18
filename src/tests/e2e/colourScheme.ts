import { expect, type Page } from '@playwright/test';
import { toRgb } from './app/pages/installedApp';

/** The page's paper, as sRGB: what "light" and "dark" mean to someone looking at it. */
async function paper(page: Page) {
	const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
	return toRgb(page, background);
}

const brightness = ([r, g, b]: readonly number[]) => ((r ?? 0) + (g ?? 0) + (b ?? 0)) / 3;

/** The page is light or dark, as someone looking at it would say. */
export async function expectScheme(page: Page, scheme: 'light' | 'dark') {
	await expect
		.poll(async () => brightness(await paper(page)), { message: `the page is ${scheme}` })
		[scheme === 'dark' ? 'toBeLessThan' : 'toBeGreaterThan'](128);
}
