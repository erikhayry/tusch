import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, test, type Page } from '@playwright/test';
import { createViewableComic } from '../../../routes/(local)/comic/[id]/view/test/utils/viewableComic';
import { LandingPage } from '../../../routes/(local)/test/utils/landingPage';
import { failedGeneration } from '../aiFailures';
import { comicFrom, Given, Then, When } from '../bdd';
import { createComic, storedComic } from '../createdComic';
import { gotoHydrated } from '../gotoHydrated';
import { MOCK_IMAGE_ALT } from '../imageFormat';
import { activate } from '../keyboard';
import { cacheNames, visitWithServiceWorker } from '../serviceWorker';

// The worker installs by fetching the whole build, then each scenario reloads: give it room.
const slow = () => test.slow();

// REQ-93-1

// The link and theme colour come from app.html, the same on every page: a page the server
// renders and a comic's page, rendered in the browser, prove it.
When(/^I look at (my library|a comic's page)$/, async ({ page }, where: string) => {
	const url = where === 'my library' ? '/' : `/comic/${await createComic(page)}`;
	await gotoHydrated(page, url);
});

Then('it links a web app manifest and a theme colour', async ({ page }) => {
	const manifest = page.locator('link[rel="manifest"]');
	await expect(manifest).toHaveCount(1);
	await expect(manifest).toHaveAttribute('href', /.+/);
	await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
});

Then(
	/^the manifest names the app "([^"]*)", opens standalone at "([^"]*)", and its 192 px, 512 px, maskable and SVG icons are images$/,
	async ({ page }, name: string, start: string) => {
		const href = await page.locator('link[rel="manifest"]').getAttribute('href');
		const response = await page.request.get(new URL(href ?? '', page.url()).href);
		expect(response.ok()).toBe(true);
		const manifest = await response.json();
		expect(manifest).toMatchObject({
			name,
			short_name: name,
			display: 'standalone',
			start_url: start,
		});
		const colour = /^#[0-9a-f]{3,8}$/i;
		expect(manifest.theme_color).toMatch(colour);
		expect(manifest.background_color).toMatch(colour);
		const icons: { src: string; sizes?: string; type?: string; purpose?: string }[] =
			manifest.icons;
		const has = (match: (icon: (typeof icons)[number]) => boolean) => icons.some(match);
		expect(has((i) => i.sizes === '192x192' && i.type === 'image/png')).toBe(true);
		expect(has((i) => i.sizes === '512x512' && i.type === 'image/png')).toBe(true);
		expect(has((i) => i.type === 'image/png' && !!i.purpose?.includes('maskable'))).toBe(true);
		expect(has((i) => i.type === 'image/svg+xml')).toBe(true);
		for (const icon of icons) {
			const image = await page.request.get(new URL(icon.src, response.url()).href);
			expect(image.ok(), icon.src).toBe(true);
			expect(image.headers()['content-type'], icon.src).toMatch(/^image\//);
		}
	},
);

// REQ-93-2, REQ-93-3

Given(
	/^I made a comic with images and visited (Tusch once|its first panel) with (?:its|the) service worker$/,
	async ({ page, ctx }, where: string) => {
		slow();
		const comic = await createViewableComic(page);
		ctx.comic = comic;
		const url = where === 'Tusch once' ? '/' : `/comic/${comic.id}/${comic.panels[0]?.id}`;
		await visitWithServiceWorker(page, url);
	},
);

const OFFLINE_PAGES: Record<string, (comic: Comic) => string> = {
	'my library': () => '/',
	'its comic page': ({ id }) => `/comic/${id}`,
	'its first panel': ({ id, panels }) => `/comic/${id}/${panels[0]?.id}`,
	'its viewer': ({ id }) => `/comic/${id}/view`,
};

When(
	/^I go offline and open (my library|its comic page|its first panel|its viewer)$/,
	async ({ page, context, ctx }, where: string) => {
		await context.setOffline(true);
		await gotoHydrated(page, OFFLINE_PAGES[where]?.(comicFrom(ctx)) ?? '/');
	},
);

Then(
	/^(its card|its title|its image|its title and an image) shows?$/,
	async ({ page, ctx }, what: string) => {
		const { title } = comicFrom(ctx);
		if (what === 'its card') {
			// A comic's title is not a heading on the list; the shared card locator finds it.
			await expect(new LandingPage(page).card(title)).toBeVisible();
			return;
		}
		if (what === 'its image') {
			await expect(page.getByRole('img', { name: MOCK_IMAGE_ALT }).first()).toBeVisible();
			return;
		}
		await expect(page.getByRole('heading', { name: title, level: 1, exact: true })).toBeVisible();
		if (what.endsWith('an image')) {
			await expect(page.getByRole('main').getByRole('img').first()).toBeVisible();
		}
	},
);

const generateNewImage = (page: Page) =>
	page.getByRole('button', { name: m.generateNewImage(), exact: true });

When('I go offline and press {string}', async ({ page, context, ctx }, button: string) => {
	expect(button).toBe(m.generateNewImage());
	ctx.newComic = await storedComic(page, comicFrom(ctx).id);
	await context.setOffline(true);
	await activate(page, generateNewImage(page));
});

When(
	'the network answers the image request with the error {string} and I press {string}',
	async ({ page }, message: string, button: string) => {
		expect(button).toBe(m.generateNewImage());
		await page.route(/\?\/create-panel-image/, (route) =>
			route.fulfill({
				status: 500,
				contentType: 'application/json',
				body: JSON.stringify({ type: 'error', error: { message } }),
			}),
		);
		await activate(page, generateNewImage(page));
	},
);

When(
	'the network answers Settings with a page {string} and I go to Settings',
	async ({ page }, heading: string) => {
		await page.route(/\/settings$/, (route) =>
			route.fulfill({ contentType: 'text/html', body: `<h1>${heading}</h1>` }),
		);
		await page.goto('/settings');
	},
);

Then(
	'the image fails with {string}, and the comic is unchanged',
	async ({ page, ctx }, button: string) => {
		expect(button).toBe(m.tryAgain());
		await expect(
			failedGeneration(page).getByRole('button', { name: button, exact: true }),
		).toBeVisible();
		expect(await storedComic(page, comicFrom(ctx).id)).toEqual(ctx.newComic);
	},
);

Then('the failure shows {string}', async ({ page }, message: string) => {
	await expect(failedGeneration(page)).toContainText(message);
});

// REQ-93-4

Given(
	'my browser has the cache {string} from an older version of Tusch',
	async ({ page }, name: string) => {
		slow();
		// A static file has no worker, so the old cache is in place before the worker installs.
		await page.goto('/robots.txt');
		await page.evaluate((cache) => caches.open(cache), name);
		expect(await cacheNames(page)).toEqual([name]);
	},
);

When('I open Tusch and its service worker installs', async ({ page }) => {
	await visitWithServiceWorker(page);
});

Then('only one cache is left, and {string} is gone', async ({ page }, name: string) => {
	await expect.poll(() => cacheNames(page)).toHaveLength(1);
	expect(await cacheNames(page)).not.toContain(name);
});
