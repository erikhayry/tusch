import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Given, Then, When } from '../../bdd';
import { createComic } from '../../createdComic';
import { activate } from '../../keyboard';
import { API_PATHS } from '../../requests';
import { VIEWS } from '../../views';
import { storedComic, storedComics } from '../../storage';
import { ReaderPage } from '../../reader/pages/readerPage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { makeImage } from '../../panelImages';
import { gotoHydrated } from '../../gotoHydrated';
import { LibraryPage } from '../../library/pages/libraryPage';
import { UPRIGHT } from '../../safeArea';
import { cacheNames, visitWithServiceWorker } from '../../serviceWorker';
import { HeaderPage } from '../pages/headerPage';
import {
	head,
	headerColour,
	type IconReading,
	near,
	readIcons,
	type Rgb,
	toRgb,
} from '../pages/installedApp';

// What a When step read, for its Then steps: kept per page, as scenarios run in parallel.
const ICONS = new WeakMap<Page, IconReading[]>();
const BARS = new WeakMap<Page, { bar: Rgb; header: Rgb }[]>();
const WORDMARKS = new WeakMap<Page, { wordmark: Rgb; text: Rgb }[]>();

async function openOnPhone(page: Page) {
	await page.setViewportSize(UPRIGHT.viewport);
	await new LibraryPage(page).goto();
}

Given('I open my library in Safari on an iPhone', async ({ page }) => openOnPhone(page));

Given('I installed Tusch', async ({ page }) => openOnPhone(page));

Given('I open my library in a browser with no notch or home bar', async ({ page }) => {
	await new LibraryPage(page).goto();
});

Given('I have never chosen a theme', async () => {
	// Each scenario starts from empty storage, so no choice is stored.
});

When(
	'I look at the Tusch icon in every size the app offers, and in the browser tab',
	async ({ page }) => {
		ICONS.set(page, await readIcons(page));
	},
);

When('I add it to my home screen', async () => {
	// iOS reads the head's tags and the icon they point to; the Then steps read the same.
});

When('I open it from my home screen', async () => {
	// The launch screen is drawn from the manifest; the Then step reads it the same way.
});

When(
	'I open my library with a light and then a dark colour scheme on my system',
	async ({ page }) => {
		const bars: { bar: Rgb; header: Rgb }[] = [];
		const wordmarks: { wordmark: Rgb; text: Rgb }[] = [];
		const colour = (locator: Locator) =>
			locator.evaluate((element) => getComputedStyle(element).color);
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			await gotoHydrated(page, '/');
			const { themeColor } = await head(page);
			bars.push({ bar: await toRgb(page, themeColor ?? ''), header: await headerColour(page) });
			const header = new HeaderPage(page);
			wordmarks.push({
				wordmark: await toRgb(page, await colour(header.bannerLink(m.tusch()))),
				text: await toRgb(page, await colour(page.locator('body'))),
			});
		}
		BARS.set(page, bars);
		WORDMARKS.set(page, wordmarks);
	},
);

When('I look at my library', async ({ page }) => {
	await new LibraryPage(page).goto();
});

Then('each one is the same black "T" in the wordmark\'s letters on white', async ({ page }) => {
	const icons = ICONS.get(page) ?? [];
	// The manifest's four, the home-screen icon and the tab's.
	expect(icons.length).toBeGreaterThanOrEqual(6);
	const plain = icons.filter((icon) => !icon.maskable);
	for (const icon of plain) {
		expect(icon.share.mark, `${icon.src} has the black "T"`).toBeGreaterThan(0.02);
		expect(icon.share.ground, `${icon.src} is mostly white`).toBeGreaterThan(0.5);
		expect(icon.groundToEdges, `${icon.src} is white to its edges`).toBe(true);
	}
	const [first, ...rest] = plain;
	for (const icon of rest) {
		// The same drawing at every size.
		for (const [index, edge] of (first?.mark ?? []).entries()) {
			expect(icon.mark?.[index], icon.src).toBeCloseTo(edge, 1);
		}
	}
	for (const icon of icons.filter((entry) => entry.type.includes('png') && entry.stated)) {
		expect([icon.width, icon.height], `${icon.src} is the size it states`).toEqual([
			icon.stated,
			icon.stated,
		]);
	}
});

Then(
	'the version my phone crops to a circle or rounded square keeps the whole "T"',
	async ({ page }) => {
		const maskable = (ICONS.get(page) ?? []).filter((icon) => icon.maskable);
		expect(maskable.length).toBeGreaterThan(0);
		for (const icon of maskable) {
			expect(icon.groundToEdges, `${icon.src} is white to the edges`).toBe(true);
			expect(icon.share.mark).toBeGreaterThan(0.02);
			// The central 80 %, which a circular mask keeps.
			const [left, top, right, bottom] = icon.mark ?? [0, 0, 1, 1];
			expect(Math.min(left, top)).toBeGreaterThanOrEqual(0.1);
			expect(Math.max(right, bottom)).toBeLessThanOrEqual(0.9);
		}
	},
);

Then('it gets the Tusch icon and the title {string}', async ({ page }, title: string) => {
	const tags = await head(page);
	expect(tags.title).toBe(title);
	const [icon] = tags.appleIcons;
	expect(icon, 'an apple-touch-icon link').toBeDefined();
	const touch = (await readIcons(page)).find((reading) => reading.src.endsWith(icon!.href));
	expect(touch?.type).toContain('image/png');
	expect([touch?.width, touch?.height]).toEqual([180, 180]);
});

Then("it opens as an app, without the browser's address bar", async ({ page }) => {
	const tags = await head(page);
	expect(tags.capable).toBe('yes');
	expect(tags.manifest?.display).toBe('standalone');
});

Then(
	'the launch screen shows the Tusch icon on the same background colour as my library',
	async ({ page }) => {
		const { manifest } = await head(page);
		expect(manifest).toMatchObject({ name: 'Tusch', display: 'standalone' });
		const big = (manifest?.icons ?? []).find(
			(icon: { sizes?: string; type?: string; purpose?: string }) =>
				icon.sizes === '512x512' && icon.type === 'image/png' && !icon.purpose,
		);
		expect(big, 'a 512 px icon without a purpose').toBeDefined();
		await page.emulateMedia({ colorScheme: 'light' });
		const background = await toRgb(
			page,
			await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
		);
		expect(near(await toRgb(page, manifest.background_color), background, 2)).toBe(true);
	},
);

Then(
	"the browser's bar is the header's white, then its near-black, matching the header",
	async ({ page }) => {
		const bars = BARS.get(page) ?? [];
		expect(bars).toHaveLength(2);
		for (const { bar, header } of bars) {
			expect(near(bar, header, 6), `bar ${bar} matches the header ${header}`).toBe(true);
		}
		const [light, dark] = bars.map(({ bar }) => bar);
		expect(near(light ?? [0, 0, 0], [255, 255, 255], 6), 'white in a light scheme').toBe(true);
		expect(Math.max(...(dark ?? [255])), 'near-black in a dark scheme').toBeLessThan(40);
	},
);

// REQ-783-1

Then(
	'the {string} wordmark is black, then white, the same colour as the text',
	async ({ page }, name: string) => {
		expect(name).toBe(m.tusch());
		const marks = WORDMARKS.get(page) ?? [];
		expect(marks).toHaveLength(2);
		for (const { wordmark, text } of marks) {
			expect(near(wordmark, text, 2), `wordmark ${wordmark} is the text's ${text}`).toBe(true);
		}
		const [light, dark] = marks.map(({ wordmark }) => wordmark);
		expect(Math.max(...(light ?? [255])), 'black in a light scheme').toBeLessThan(40);
		expect(Math.min(...(dark ?? [0])), 'white in a dark scheme').toBeGreaterThan(230);
	},
);

Then('every page looks exactly as it did before', async ({ page }) => {
	// The inset padding is zero without insets: nothing is offset from the screen's edges.
	const edges = await new HeaderPage(page).banner.evaluate((banner) => {
		const box = banner.getBoundingClientRect();
		return {
			top: box.top,
			left: box.left,
			sideways: document.documentElement.scrollWidth - window.innerWidth,
		};
	});
	expect(edges).toEqual({ top: 0, left: 0, sideways: 0 });
});

// REQ-93-1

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

// REQ-93-4

Given(
	'my browser has the cache {string} from an older version of Tusch',
	async ({ page }, name: string) => {
		// A static file loads no app, so no worker: the old cache is in place before it installs.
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

// REQ-93-3

Given(
	'I made a comic with images and visited its first panel with the service worker',
	async ({ page, ctx }) => {
		ctx.comicUrl = await createComic(page);
		await makeImage(page, ctx);
		await visitWithServiceWorker(page, page.url());
	},
);

When('I go offline and press "Generate new image"', async ({ page, context, ctx }) => {
	ctx.before = await storedComics(page);
	await context.setOffline(true);
	await new WorkspacePage(page).startImage();
});

Then('the image fails with "Try again", and the comic is unchanged', async ({ page, ctx }) => {
	const failed = activityCard(page, 'panel', 'failed');
	await expect(failed.getByRole('button', { name: m.tryAgain(), exact: true })).toBeVisible();
	expect(await storedComics(page)).toEqual(ctx.before);
});

When(
	'the network answers the image request with the error {string} and I press "Generate new image"',
	async ({ page, ctx }, message: string) => {
		ctx.card = 'panel';
		// The answer a provider failure gets, as the API sends it (src/lib/api/api-error.ts).
		await page.route(
			(url) => url.pathname === API_PATHS.panelImage,
			(route) =>
				route.fulfill({
					status: 502,
					contentType: 'application/json',
					body: JSON.stringify({ _tag: 'ProviderError', code: 'provider_error', message }),
				}),
		);
		await new WorkspacePage(page).startImage();
	},
);

Then('the failure shows {string}', async ({ page }, message: string) => {
	const failed = activityCard(page, 'panel', 'failed');
	await activate(page, failed.getByRole('button', { name: m.showDetails() }));
	await expect(failed.locator('pre')).toHaveText(message);
});

When(
	'the network answers Settings with a page {string} and I go to Settings',
	async ({ page, context }, text: string) => {
		// On the context, so it sees the service worker's fetch too: the worker asks the network.
		await context.route(
			(url) => url.pathname === VIEWS.settings,
			(route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><p>${text}</p>` }),
		);
		await page.goto(VIEWS.settings);
	},
);

// Only the network's own page: "I see …" is also a field error's step on the title.
Then(/^I see "(mocked [^"]*)"$/, async ({ page }, text: string) => {
	await expect(page.getByText(text, { exact: true })).toBeVisible();
});

// REQ-93-2

Given(
	'I made a comic with images and visited Tusch once with its service worker',
	async ({ page, ctx }) => {
		ctx.comicUrl = await createComic(page);
		await makeImage(page, ctx);
		await visitWithServiceWorker(page);
	},
);

const OFFLINE_PAGES = {
	'my library': () => '/',
	'its comic page': (comicUrl: string) => comicUrl,
	'its first panel': (comicUrl: string) => comicUrl,
	'its viewer': (comicUrl: string) => `${new URL(comicUrl, 'http://tusch').pathname}/read`,
} as const;

When(
	/^I go offline and open (my library|its comic page|its first panel|its viewer)$/,
	async ({ page, context, ctx }, where: keyof typeof OFFLINE_PAGES) => {
		await context.setOffline(true);
		await gotoHydrated(page, OFFLINE_PAGES[where](ctx.comicUrl!));
		if (where === 'its first panel') {
			await new WorkspacePage(page).openPanel(1);
		}
	},
);

/** Waits until `image` has its file: it was read from this browser's storage, offline. */
const loaded = (image: Locator) =>
	expect
		.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
		.toBeGreaterThan(0);

Then('its card shows', async ({ page, ctx }) => {
	const title = (await storedComic(page, ctx.comicUrl!)).title;
	await expect(new LibraryPage(page).tile(title)).toBeVisible();
});

Then('its title shows', async ({ page, ctx }) => {
	const title = (await storedComic(page, ctx.comicUrl!)).title;
	await expect(new WorkspacePage(page).title).toHaveText(title);
});

Then('its image shows', async ({ page }) => {
	const image = new WorkspacePage(page).image;
	await expect(image).toBeVisible();
	await loaded(image);
});

Then('its title and an image show', async ({ page, ctx }) => {
	const reader = new ReaderPage(page, ctx.comicUrl!);
	await expect(reader.title).toHaveText((await storedComic(page, ctx.comicUrl!)).title);
	await loaded(reader.images.first());
});
