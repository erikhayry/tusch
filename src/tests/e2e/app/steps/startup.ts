// The installed app's start (#834), in a real app window (`installed`, bdd.ts).
import { expect, type Page } from '@playwright/test';
import { THEME_STORAGE_KEY } from '#lib/features/settings/contracts/theme.ts';
import { m } from '#lib/paraglide/messages.js';
import { ICON_SIDE, STARTUP_COLOURS } from '../../../../startup/startup-screen';
import { LAUNCH_DIR, LAUNCH_IMAGES } from '../../../../startup/launch-images';
import { type Ctx, Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { visitWithServiceWorker } from '../../serviceWorker';
import { markOf, near, toRgb, token } from '../pages/installedApp';

const LOOKS = { 'black on white': 'light', 'white on near-black': 'dark' } as const;
const ADDRESSES = { 'my library': '/', 'an unknown page': '/nothing/here' } as const;

/** Every script of the app's, which the page asks for but index.html doesn't hold. */
const APP_CODE = '**/assets/*.js';

/** Opens `address` with the app's code held back; `ctx.releaseCode` lets it through. */
async function openWithoutCode(page: Page, ctx: Ctx, address = '/') {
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

const picture = (page: Page) => page.locator('#startup svg');

Given(
	/^my system asks for a (light|dark) colour scheme on my phone$/,
	async ({ installed }, colorScheme: 'light' | 'dark') => {
		await installed.emulateMedia({ colorScheme });
	},
);

Given('I chose "Dark" in the installed app\'s Settings', async ({ installed }) => {
	await gotoHydrated(installed, '/settings');
	const dark = installed.getByRole('radio', { name: m.themeDark(), exact: true });
	await dark.focus();
	await installed.keyboard.press('Space');
	await expect
		.poll(() => installed.evaluate((key) => localStorage.getItem(key), THEME_STORAGE_KEY))
		.toBe('dark');
});

Given(/^my browser asks for (English|Swedish)$/, async ({ installed }, language: string) => {
	const languages = language === 'Swedish' ? ['sv-SE', 'en-GB'] : ['en-GB', 'sv-SE'];
	await installed.addInitScript((wanted) => {
		Object.defineProperty(navigator, 'languages', { get: () => wanted });
	}, languages);
});

When('I open the installed app before any of its code has arrived', async ({ installed, ctx }) =>
	openWithoutCode(installed, ctx),
);

When(
	/^I open the installed app at (my library|an unknown page) before any of its code has arrived$/,
	async ({ installed, ctx }, address: keyof typeof ADDRESSES) =>
		openWithoutCode(installed, ctx, ADDRESSES[address]),
);

When('I open the installed app and its code never arrives', async ({ installed, ctx }) =>
	openWithoutCode(installed, ctx),
);

When('the code arrives', async ({ installed, ctx }) => {
	await expect(picture(installed)).toBeVisible();
	ctx.releaseCode?.();
});

// REQ-834-1, REQ-834-2

Then(
	/^I see only the Tusch "T", (black on white|white on near-black), in the same place and size as in the launch picture$/,
	async ({ installed }, look: keyof typeof LOOKS) => {
		const scheme = LOOKS[look];
		await expect(picture(installed)).toBeVisible();
		await expect(installed.getByText(m.startupSlow())).toBeHidden();
		const shot = await markOf(installed, await installed.screenshot(), STARTUP_COLOURS[scheme]);
		const launch = LAUNCH_IMAGES.find(
			(image) => image.width === 402 * 3 && image.height === 874 * 3 && image.scheme === scheme,
		);
		const drawn = await installed.request.get(launch?.href ?? '');
		const system = await markOf(installed, await drawn.body(), STARTUP_COLOURS[scheme]);
		expect(shot.groundToEdges && system.groundToEdges).toBe(true);
		for (const [index, edge] of shot.box.entries()) {
			// Less than a pixel apart on the screen.
			const side = index % 2 === 0 ? 402 : 874;
			expect(Math.abs(edge - system.box[index]!) * side).toBeLessThan(1);
		}
	},
);

Then('the status bar has the same colour', async ({ installed }) => {
	const [bar, ground] = await installed.evaluate(() => [
		document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? '',
		getComputedStyle(document.getElementById('startup')!).backgroundColor,
	]);
	expect(near(await toRgb(installed, bar!), await toRgb(installed, ground!), 0)).toBe(true);
});

// REQ-834-3

Then(
	/^(my library|"Not found") shows, and the picture is gone$/,
	async ({ installed }, screen: string) => {
		const heading = screen === 'my library' ? m.yourComics() : m.notFoundTitle();
		await expect(
			installed.getByRole('heading', { level: 1, name: heading, exact: true }),
		).toBeVisible();
		await expect(installed.locator('#startup')).toHaveCount(0);
		// The first frame repeats the header's colours: they are still the same.
		const { ground, mark } = STARTUP_COLOURS.light;
		expect(await token(installed, '--surface')).toEqual(await toRgb(installed, ground));
		expect(await token(installed, '--on-surface')).toEqual(await toRgb(installed, mark));
	},
);

// REQ-834-4

Then('at first there is no message', async ({ installed }) => {
	await expect(picture(installed)).toBeVisible();
	await expect(installed.getByRole('link')).toHaveCount(0);
});

Then(
	'after 8 seconds I read {string}, and {string} opens the app again',
	async ({ installed }, message: string, button: string) => {
		// The browser's own clock for the animation, moved on rather than waited for.
		const wait = await installed.evaluate(() => {
			const [slow] = document.getAnimations();
			const { delay } = slow!.effect!.getComputedTiming();
			slow!.currentTime = delay! - 50;
			return delay;
		});
		expect(wait).toBe(8000);
		await expect(installed.getByText(message, { exact: false })).toBeVisible();
		await installed.unrouteAll({ behavior: 'ignoreErrors' });
		await activate(installed, installed.getByRole('link', { name: button, exact: true }));
		await installed.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		await expect(installed.locator('#startup')).toHaveCount(0);
	},
);

// REQ-834-5

Then(
	'a screen reader hears {string} once, and nothing of the picture',
	async ({ installed }, text: string) => {
		await expect(installed.locator('body')).toMatchAriaSnapshot(`- status: ${text}`);
		await expect(installed.getByText(text)).toHaveCount(1);
		await expect(picture(installed)).toHaveAttribute('aria-hidden', 'true');
	},
);

// REQ-834-6

When('I open Tusch in a browser tab before any of its code has arrived', async ({ page, ctx }) =>
	openWithoutCode(page, ctx),
);

Then('the page is empty', async ({ page }) => {
	await expect(page.locator('#startup')).toBeHidden();
	await expect(page.locator('body')).toHaveText('', { useInnerText: true });
});

// REQ-834-7

When('I add Tusch to the home screen of an iPhone or iPad', async ({ page }) => {
	await gotoHydrated(page, '/');
});

Then(
	'there is a launch picture for every screen in the list, upright and on its side, light and dark',
	async ({ page }) => {
		const links = await page
			.locator('link[rel="apple-touch-startup-image"]')
			.evaluateAll((all) =>
				all.map((link) => ({ href: link.getAttribute('href'), media: link.getAttribute('media') })),
			);
		expect(links).toEqual(LAUNCH_IMAGES.map(({ href, media }) => ({ href, media })));
		expect(new Set(links.map(({ media }) => media)).size).toBe(links.length);
		// iOS shows them only with its own name for an installed app.
		await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
			'content',
			'yes',
		);
	},
);

Then(
	/^each (light|dark) one has the Tusch "T" in the middle, as big as in the first frame$/,
	async ({ page }, wanted: string) => {
		for (const { href, width, height, ratio, scheme } of LAUNCH_IMAGES.filter(
			(image) => image.scheme === wanted,
		)) {
			const answer = await page.request.get(href);
			expect(answer.headers()['content-type'], href).toBe('image/png');
			const found = await markOf(page, await answer.body(), STARTUP_COLOURS[scheme], ratio);
			expect([found.width, found.height], href).toEqual([width, height]);
			expect(found.groundToEdges, href).toBe(true);
			const [left, top, right, bottom] = found.box;
			// The "T" is 300 of the icon's 512, and a little off its middle, as in the icon.
			expect((bottom - top) * height, href).toBeCloseTo((300 / 512) * ICON_SIDE * ratio, -1);
			expect((left + right) / 2, href).toBeCloseTo(0.5, 1);
			expect((top + bottom) / 2, href).toBeCloseTo(0.5, 1);
		}
	},
);

// REQ-834-8, REQ-834-9

Given('I opened the installed app once', async ({ installed }) => {
	await visitWithServiceWorker(installed);
});

When("I open it again and the network doesn't answer", async ({ installed }) => {
	// On the context, so it sees the service worker's fetch: the page's address never answers.
	await installed.context().route(
		(url) => url.pathname === '/',
		() => {},
	);
	await installed.goto('/', { waitUntil: 'commit' });
});

Then('my library shows after about a second', async ({ installed }) => {
	await expect(
		installed.getByRole('heading', { level: 1, name: m.yourComics(), exact: true }),
	).toBeVisible();
	const waited = await installed.evaluate(() => {
		const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
		return entry!.responseStart;
	});
	expect(waited).toBeGreaterThan(900);
	expect(waited).toBeLessThan(3000);
});

Then('no launch picture is stored with the app', async ({ installed }) => {
	const stored = await installed.evaluate(async () => {
		const [name] = await caches.keys();
		const requests = await (await caches.open(name!)).keys();
		return requests.map(({ url }) => new URL(url).pathname);
	});
	expect(stored).toContain('/icon.svg');
	expect(stored.filter((path) => path.startsWith(LAUNCH_DIR))).toEqual([]);
});
