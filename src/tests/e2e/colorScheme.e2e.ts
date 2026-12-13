import { expect, type Page } from '@playwright/test';
import { luminance } from './contrast';
import { gotoHydrated } from './gotoHydrated';
import { PATHS, PLAIN_VIEWS, test } from './views';

/**
 * The page's colours: shadcn-svelte's base layer paints `<body>` (#451), and the root carries
 * the colour scheme that native controls follow.
 */
function rootColors(page: Page) {
	return page.evaluate(() => {
		const body = getComputedStyle(document.body);
		return {
			background: body.backgroundColor,
			text: body.color,
			colorScheme: getComputedStyle(document.documentElement).colorScheme,
		};
	});
}

test.describe('dark colour scheme', { tag: '@REQ-044' }, () => {
	test.use({ colorScheme: 'dark' });

	for (const name of PLAIN_VIEWS) {
		test(`${name} has light text on a dark background and dark native controls`, async ({
			openView,
		}) => {
			const { background, text, colorScheme } = await rootColors(await openView(name));
			expect(luminance(background)).toBeLessThan(luminance(text));
			expect(colorScheme).toContain('dark');
		});
	}
});

test.describe('light colour scheme', { tag: '@REQ-044' }, () => {
	test.use({ colorScheme: 'light' });

	// The reader follows the theme too (REQ-419), so in a light scheme it is light.
	for (const name of PLAIN_VIEWS) {
		test(`${name} has dark text on a light background`, async ({ openView }) => {
			const { background, text } = await rootColors(await openView(name));
			expect(luminance(text)).toBeLessThan(luminance(background));
		});
	}
});

test('the colour scheme updates without a reload', { tag: '@REQ-044' }, async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await gotoHydrated(page, PATHS.landing);
	const light = await rootColors(page);
	expect(luminance(light.text)).toBeLessThan(luminance(light.background));

	await page.emulateMedia({ colorScheme: 'dark' });
	await expect
		.poll(async () => luminance((await rootColors(page)).background))
		.toBeLessThan(luminance(light.background));
	const dark = await rootColors(page);
	expect(luminance(dark.background)).toBeLessThan(luminance(dark.text));
});
