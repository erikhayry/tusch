import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { addPanelDialog, openAddPanel } from '../addPanel';
import { Given, test, Then, When, type Ctx } from '../bdd';
import { createComic, storedComic } from '../createdComic';
import { gotoHydrated } from '../gotoHydrated';
import { bottomGap, clearance, settle, setSafeArea, SIDEWAYS, UPRIGHT } from '../safeArea';
import { pageColours } from '../../../routes/(local)/comic/[id]/view/test/utils/pageColours';
import { HeaderPage } from '../utils/headerPage';
import { LandingPage } from '../../../routes/(local)/test/utils/landingPage';

type Rgb = [number, number, number];

/** What the browser and the phone read: the head's tags and the manifest. */
async function head(page: Page) {
	return page.evaluate(async () => {
		const attribute = (selector: string, name: string) =>
			document.querySelector(selector)?.getAttribute(name) ?? null;
		const manifestUrl = attribute('link[rel="manifest"]', 'href');
		const manifest = manifestUrl ? await (await fetch(manifestUrl)).json() : null;
		const links = (selector: string) =>
			[...document.querySelectorAll(selector)].map((link) => ({
				href: link.getAttribute('href') ?? '',
				sizes: link.getAttribute('sizes'),
			}));
		return {
			manifest,
			manifestUrl,
			viewport: attribute('meta[name="viewport"]', 'content'),
			themeColor: attribute('meta[name="theme-color"]', 'content'),
			title: attribute('meta[name="apple-mobile-web-app-title"]', 'content'),
			capable: attribute('meta[name="mobile-web-app-capable"]', 'content'),
			appleIcons: links('link[rel="apple-touch-icon"]'),
			tabIcons: links('link[rel~="icon"]'),
		};
	});
}

/** Any CSS colour (the theme's oklch values, a hex) as rgb, through a canvas. */
async function toRgb(page: Page, colour: string): Promise<Rgb> {
	return page.evaluate((css) => {
		const context = document.createElement('canvas').getContext('2d');
		if (!context) {
			throw new Error('No canvas');
		}
		context.fillStyle = '#000';
		context.fillStyle = css;
		context.clearRect(0, 0, 1, 1);
		context.fillRect(0, 0, 1, 1);
		const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
		return [r, g, b] as Rgb;
	}, colour);
}

/** The header's own background: the colour the browser's bar must match (REQ-479-4). */
function headerColour(page: Page) {
	return new HeaderPage(page).banner.evaluate((el) => getComputedStyle(el).backgroundColor);
}

/** A theme token's colour in the colour scheme the page has now. */
async function token(page: Page, name: string): Promise<Rgb> {
	const value = await page.evaluate(
		(variable) => getComputedStyle(document.documentElement).getPropertyValue(variable).trim(),
		name,
	);
	return toRgb(page, value);
}

function near(a: Rgb, b: Rgb, tolerance = 12) {
	return a.every((channel, index) => Math.abs(channel - b[index]) <= tolerance);
}

type IconReading = {
	src: string;
	/** The size the manifest or the tag states, when it states one. */
	stated: number | null;
	maskable: boolean;
	width: number;
	height: number;
	type: string;
	/** Share of the pixels that are each token's colour. */
	share: { red: number; yellow: number; ink: number };
	/** The red pixels' box as a fraction of the icon: left, top, right, bottom. */
	red: [number, number, number, number] | null;
	/** Whether an ink pixel sits just inside each edge's middle. */
	inkOnEdges: boolean;
	/** Whether the four corners and edge middles are yellow (the full-bleed icon). */
	yellowToEdges: boolean;
};

/** Every icon the app offers: the manifest's, the home-screen icon and the tab's. */
async function readIcons(page: Page): Promise<IconReading[]> {
	const { manifest, manifestUrl, appleIcons, tabIcons } = await head(page);
	const palette = {
		red: await token(page, '--primary'),
		yellow: await token(page, '--secondary'),
		ink: await token(page, '--border'),
	};
	const entries = [
		...(manifest?.icons ?? []).map((icon: { src: string; sizes?: string; purpose?: string }) => ({
			src: new URL(icon.src, new URL(manifestUrl ?? '/', page.url())).href,
			sizes: icon.sizes ?? null,
			maskable: !!icon.purpose?.includes('maskable'),
		})),
		...[...appleIcons, ...tabIcons].map((icon) => ({
			src: new URL(icon.href, page.url()).href,
			sizes: icon.sizes,
			maskable: false,
		})),
	];
	const readings: IconReading[] = [];
	for (const entry of entries) {
		readings.push(
			await page.evaluate(
				async ({ entry, palette }) => {
					const response = await fetch(entry.src);
					const type = response.headers.get('content-type') ?? '';
					const image = new Image();
					image.src = URL.createObjectURL(await response.blob());
					await image.decode();
					const side = 96;
					const canvas = document.createElement('canvas');
					canvas.width = canvas.height = side;
					const context = canvas.getContext('2d');
					if (!context) {
						throw new Error('No canvas');
					}
					context.drawImage(image, 0, 0, side, side);
					const { data } = context.getImageData(0, 0, side, side);
					const close = (offset: number, colour: number[]) =>
						[0, 1, 2].every((i) => Math.abs(data[offset + i] - colour[i]) <= 40);
					const is = (x: number, y: number, colour: number[]) => close((y * side + x) * 4, colour);
					const count = { red: 0, yellow: 0, ink: 0 };
					let box: [number, number, number, number] | null = null;
					for (let y = 0; y < side; y++) {
						for (let x = 0; x < side; x++) {
							for (const key of ['red', 'yellow', 'ink'] as const) {
								if (is(x, y, palette[key])) {
									count[key]++;
									if (key === 'red') {
										box = box
											? [
													Math.min(box[0], x),
													Math.min(box[1], y),
													Math.max(box[2], x),
													Math.max(box[3], y),
												]
											: [x, y, x, y];
									}
								}
							}
						}
					}
					const middle = side / 2;
					const inward = [1, 2, 3, 4, 5, 6];
					const inkOnEdges = [
						inward.some((d) => is(middle, d, palette.ink)),
						inward.some((d) => is(middle, side - 1 - d, palette.ink)),
						inward.some((d) => is(d, middle, palette.ink)),
						inward.some((d) => is(side - 1 - d, middle, palette.ink)),
					].every(Boolean);
					const yellowToEdges = [
						[0, 0],
						[side - 1, 0],
						[0, side - 1],
						[side - 1, side - 1],
						[middle, 0],
						[middle, side - 1],
						[0, middle],
						[side - 1, middle],
					].every(([x, y]) => is(x, y, palette.yellow));
					const total = side * side;
					return {
						src: entry.src,
						stated:
							entry.sizes && /^\d+x\d+$/.test(entry.sizes)
								? Number(entry.sizes.split('x')[0])
								: null,
						maskable: entry.maskable,
						width: image.naturalWidth,
						height: image.naturalHeight,
						type,
						share: {
							red: count.red / total,
							yellow: count.yellow / total,
							ink: count.ink / total,
						},
						red: box && [box[0] / side, box[1] / side, (box[2] + 1) / side, (box[3] + 1) / side],
						inkOnEdges,
						yellowToEdges,
					} satisfies IconReading;
				},
				{ entry, palette },
			),
		);
	}
	return readings;
}

const ICONS = new WeakMap<Page, IconReading[]>();

Given('I open my library in Safari on an iPhone', async ({ page }) => {
	await page.setViewportSize(UPRIGHT.viewport);
	await new LandingPage(page).goto();
});

Given('I installed Tusch', async ({ page }) => {
	await page.setViewportSize(UPRIGHT.viewport);
	await new LandingPage(page).goto();
});

Given('I open my library in a browser with no notch or home bar', async ({ page }) => {
	await new LandingPage(page).goto();
});

for (const device of ['a notch', 'a home bar', 'a notch and a home bar']) {
	Given(`I installed Tusch on a phone with ${device}`, async ({ page }) => {
		await setSafeArea(page, UPRIGHT);
	});
}

When(
	'I look at the Tusch icon in every size the app offers, and in the browser tab',
	async ({ page }) => {
		ICONS.set(page, await readIcons(page));
	},
);

When('I add it to my home screen', async () => {
	// iOS reads the head's tags and the icon they point to; the Then step does the same.
});

When('I open it from my home screen', async () => {
	// The launch screen is drawn from the manifest: the Then step reads it the same way.
});

When(
	'I open my library with a light and then a dark colour scheme on my system',
	async ({ page, ctx }) => {
		ctx.bars = [];
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			await gotoHydrated(page, '/');
			const { themeColor } = await head(page);
			ctx.bars.push({
				bar: (await toRgb(page, themeColor ?? '')).join(','),
				page: (await toRgb(page, await headerColour(page))).join(','),
			});
		}
	},
);

When(
	'I open my library, a comic, a panel and the reader, upright and on its side',
	async ({ page, ctx }) => {
		test.slow();
		const comicId = await createComic(page);
		const [panel] = (await storedComic(page, comicId)).panels;
		ctx.clearance = [];
		ctx.fills = [];
		const pages = [
			{ name: 'library', path: '/', scope: 'header, main' },
			{ name: 'comic', path: `/comic/${comicId}`, scope: 'header, main' },
			{ name: 'panel', path: `/comic/${comicId}/${panel?.id}`, scope: 'header, main' },
			{ name: 'reader', path: `/comic/${comicId}/view`, scope: 'header, main' },
		];
		for (const orientation of [UPRIGHT, SIDEWAYS]) {
			await setSafeArea(page, orientation);
			for (const { name, path, scope } of pages) {
				await gotoHydrated(page, path);
				const where = `${name} ${orientation === UPRIGHT ? 'upright' : 'sideways'}`;
				// Sides always; the top only where the notch is (upright): sideways it is 0.
				const result = await clearance(page, scope, orientation.insets, ['top', 'left', 'right']);
				ctx.clearance.push({ where, ...result });
				ctx.fills.push({ where, fills: await fillsScreen(page) });
			}
		}
	},
);

/** The page background reaches every edge: the document is as large as the screen, opaque, with no sideways scroll. */
async function fillsScreen(page: Page) {
	const { background } = await pageColours(page);
	const meta = (await head(page)).viewport ?? '';
	return page.evaluate(
		({ background, meta }) => {
			const box = document.documentElement.getBoundingClientRect();
			return (
				/viewport-fit=cover/.test(meta) &&
				background !== 'rgba(0, 0, 0, 0)' &&
				box.width >= window.innerWidth &&
				box.height >= window.innerHeight &&
				document.documentElement.scrollWidth <= window.innerWidth
			);
		},
		{ background, meta },
	);
}

When('I open a panel and the create page', async ({ page, ctx }) => {
	test.slow();
	const comicId = await createComic(page);
	const [first, second] = (await storedComic(page, comicId)).panels;
	ctx.clearance = [];
	const gaps = new Map<string, number>();
	// A middle panel shows both "Prev" and "Next"; with two panels each end shows one.
	await gotoHydrated(page, `/comic/${comicId}/${second?.id ?? first?.id}`);
	await setSafeArea(page, UPRIGHT);
	for (const name of [m.previousPanel(), m.nextPanel()]) {
		const control = page.getByRole('link', { name, exact: true });
		if (await control.count()) {
			gaps.set(name, await bottomGap(page, control.first()));
		}
	}
	await gotoHydrated(page, '/comic/create');
	gaps.set(
		m.createComicSubmit(),
		await bottomGap(page, page.getByRole('button', { name: m.createComicSubmit() })),
	);
	for (const [where, gap] of gaps) {
		ctx.clearance.push({
			where,
			checked: 1,
			offenders:
				gap >= UPRIGHT.insets.bottom - 0.5 ? [] : [`${where} ${Math.round(gap)}px from the edge`],
		});
	}
});

When('I open the phone menu and the add-panel dialog', async ({ page, ctx }) => {
	test.slow();
	const comicId = await createComic(page);
	await setSafeArea(page, UPRIGHT);
	ctx.clearance = [];
	await gotoHydrated(page, '/');
	await new HeaderPage(page).openMenu();
	const all = ['top', 'left', 'right', 'bottom'] as const;
	const menu = page.getByRole('dialog');
	await expect(menu).toBeVisible();
	await settle(menu);
	ctx.clearance.push({
		where: 'phone menu',
		...(await clearance(page, '[role="dialog"]', UPRIGHT.insets, [...all])),
	});
	await page.keyboard.press('Escape');
	const [panel] = (await storedComic(page, comicId)).panels;
	await gotoHydrated(page, `/comic/${comicId}/${panel?.id}`);
	await openAddPanel(
		page,
		page.getByRole('button', { name: m.addPanelAfter({ number: 1 }), exact: true }),
	);
	await settle(addPanelDialog(page));
	ctx.clearance.push({
		where: 'add-panel dialog',
		...(await clearance(page, '[role="dialog"]', UPRIGHT.insets, [...all])),
	});
	await expect(addPanelDialog(page)).toBeVisible();
});

Then('each one is the same comic-red "T" on sunny yellow with an ink border', async ({ page }) => {
	const icons = ICONS.get(page) ?? [];
	// The manifest's four, the home-screen icon and the tab's.
	expect(icons.length).toBeGreaterThanOrEqual(6);
	const plain = icons.filter((icon) => !icon.maskable);
	for (const icon of plain) {
		expect(icon.share.red, `${icon.src} has red`).toBeGreaterThan(0.02);
		expect(icon.share.yellow, `${icon.src} has yellow`).toBeGreaterThan(0.2);
		expect(icon.inkOnEdges, `${icon.src} has an ink border`).toBe(true);
	}
	const [first, ...rest] = plain;
	for (const icon of rest) {
		// The same drawing at every size.
		for (const [index, edge] of (first?.red ?? []).entries()) {
			expect(icon.red?.[index], icon.src).toBeCloseTo(edge, 1);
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
			expect(icon.yellowToEdges, `${icon.src} is yellow to the edges`).toBe(true);
			expect(icon.share.red).toBeGreaterThan(0.02);
			// The central 80 %, which a circular mask keeps.
			const [left, top, right, bottom] = icon.red ?? [0, 0, 1, 1];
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
	const readings = await readIcons(page);
	const touch = readings.find((reading) => reading.src.endsWith(icon?.href ?? '?'));
	expect(touch?.type).toContain('image/png');
	expect([touch?.width, touch?.height]).toEqual([180, 180]);
});

Then("it opens as an app, without the browser's address bar", async ({ page }) => {
	const tags = await head(page);
	expect(tags.capable).toBe('yes');
	expect(tags.manifest?.display).toBe('standalone');
});

Then(
	'the launch screen shows the Tusch icon on the same paper colour as my library',
	async ({ page }) => {
		const { manifest } = await head(page);
		expect(manifest).toMatchObject({ name: 'Tusch', display: 'standalone' });
		const big = (manifest?.icons ?? []).find(
			(icon: { sizes?: string; type?: string; purpose?: string }) =>
				icon.sizes === '512x512' && icon.type === 'image/png' && !icon.purpose,
		);
		expect(big, 'a 512 px icon without a purpose').toBeDefined();
		await page.emulateMedia({ colorScheme: 'light' });
		const paper = await toRgb(page, (await pageColours(page)).background);
		expect(near(await toRgb(page, manifest.background_color), paper, 2)).toBe(true);
	},
);

Then(
	"the browser's bar is the header's white, then its navy, matching the header",
	async ({ ctx }) => {
		expect(ctx.bars).toHaveLength(2);
		for (const { bar, page } of ctx.bars ?? []) {
			expect(near(bar.split(',').map(Number) as Rgb, page.split(',').map(Number) as Rgb, 6)).toBe(
				true,
			);
		}
		const [light, dark] = (ctx.bars ?? []).map(({ bar }) => bar.split(',').map(Number) as Rgb);
		expect(near(light ?? [0, 0, 0], [255, 255, 255], 6), 'white in a light scheme').toBe(true);
		expect(dark?.[2], 'navy in a dark scheme').toBeGreaterThan(dark?.[0] ?? 255);
	},
);

Then("the browser's bar turns the header's navy right away", async ({ page }) => {
	await expect
		.poll(async () => {
			const { themeColor } = await head(page);
			const bar = await toRgb(page, themeColor ?? '');
			return {
				dark: bar[2] > bar[0],
				matches: near(bar, await toRgb(page, await headerColour(page)), 6),
			};
		})
		.toEqual({ dark: true, matches: true });
});

Then(
	"the header, the page and the reader's controls stay clear of the notch and the rounded corners",
	async ({ ctx }) => {
		expectClear(ctx);
	},
);

Then('the page background still fills the screen behind them', async ({ ctx }) => {
	expect(ctx.fills).toHaveLength(8);
	expect(ctx.fills?.filter((entry) => !entry.fills).map((entry) => entry.where)).toEqual([]);
});

Then(
	'"Prev", "Next" and "Create comic" at the bottom stay clear of the home bar',
	async ({ ctx }) => {
		expect(ctx.clearance?.length).toBeGreaterThanOrEqual(2);
		expectClear(ctx);
	},
);

/**
 * What keeps a pinned bar's background from reaching the screen's bottom edge: its box must
 * end at the viewport's height and, just above that edge, the element at each point is the bar
 * (or inside it), not page content scrolling underneath. Empty when it does; a bar in the page
 * flow (from 48em, out of scope) is skipped.
 */
async function unfilled(bar: Locator, across: string | null): Promise<string[]> {
	return bar.evaluate((element, acrossSelector) => {
		// From 48em the bar is `md:contents` (no box) or static: it is in the page flow, not pinned.
		const style = getComputedStyle(element);
		if (style.position === 'static' || style.display === 'contents') {
			return [];
		}
		const problems: string[] = [];
		const box = element.getBoundingClientRect();
		if (Math.abs(box.bottom - window.innerHeight) > 0.5) {
			problems.push(`box ends ${Math.round(window.innerHeight - box.bottom)}px above the edge`);
		}
		// The create bar sits inside the card's padding: its strip must span the card's width.
		const span =
			(acrossSelector ? element.closest(acrossSelector) : null)?.getBoundingClientRect() ?? box;
		const y = window.innerHeight - 2;
		for (const x of [span.left + 4, (span.left + span.right) / 2, span.right - 4]) {
			const hit = document.elementFromPoint(Math.min(Math.max(x, 0), window.innerWidth - 1), y);
			if (!hit || !element.contains(hit)) {
				problems.push(
					`${hit?.tagName.toLowerCase() ?? 'nothing'} shows at ${Math.round(x)},${Math.round(y)}`,
				);
			}
		}
		return problems;
	}, across);
}

When(
	/^I open (?:the second panel of a comic I made from the article "([^"]+)"|the create page), upright and on its side, and scroll so content passes under the bar at the bottom$/,
	async ({ page, ctx }, url?: string) => {
		test.slow();
		ctx.bottomBars = [];
		let path = '/comic/create';
		let names = [m.cancel(), m.createComicSubmit()];
		if (url) {
			const comicId = await createComic(page, url);
			const [first, second] = (await storedComic(page, comicId)).panels;
			path = `/comic/${comicId}/${second?.id ?? first?.id}`;
			names = [m.previousPanel(), m.nextPanel()];
		}
		for (const orientation of [UPRIGHT, SIDEWAYS]) {
			await setSafeArea(page, orientation);
			await gotoHydrated(page, path);
			const where = `${url ? 'panel' : 'create page'} ${orientation === UPRIGHT ? 'upright' : 'sideways'}`;
			const found: Locator[] = [];
			for (const name of names) {
				const control = page
					.getByRole('link', { name, exact: true })
					.or(page.getByRole('button', { name, exact: true }));
				if (await control.count()) {
					found.push(control.first());
				}
			}
			expect(found.length, `${where} has its buttons`).toBeGreaterThan(0);
			// Halfway down, so page content is under a pinned bar.
			await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
			// The pinned bar holds the buttons, so its fill and the buttons' clearance are two boxes.
			const bar = page.locator(url ? '[data-bottom-bar]' : '[data-sticky-footer]');
			await expect(bar, `${where} has its bottom bar`).toHaveCount(1);
			const problems = await unfilled(bar, url ? null : '[data-slot="card"]');
			const hidden: string[] = [];
			for (const control of found) {
				const gap = await bottomGap(page, control);
				if (gap < orientation.insets.bottom - 0.5) {
					hidden.push(`${await control.innerText()} ${Math.round(gap)}px from the edge`);
				}
			}
			ctx.bottomBars.push({ where, unfilled: problems, hidden, checked: names });
		}
	},
);

Then(
	"the bar's background fills the screen down to its bottom edge, with no page content showing below it",
	async ({ ctx }) => {
		expect(ctx.bottomBars).toHaveLength(2);
		for (const { where, unfilled: problems } of ctx.bottomBars ?? []) {
			expect(problems, where).toEqual([]);
		}
	},
);

Then(
	'{string} and {string} stay clear of the home bar',
	async ({ ctx }, first: string, second: string) => {
		expect(ctx.bottomBars).toHaveLength(2);
		for (const { where, hidden, checked } of ctx.bottomBars ?? []) {
			expect(checked, where).toEqual([first, second]);
			expect(hidden, where).toEqual([]);
		}
	},
);

Then('all their content and buttons stay clear of both', async ({ ctx }) => {
	expect(ctx.clearance).toHaveLength(2);
	expectClear(ctx);
});

Then('every page looks exactly as it did before', async ({ page }) => {
	// The inset padding is zero without insets: nothing is offset from the screen's edges.
	const edges = await page.evaluate(() => {
		const banner = document.querySelector('header')?.getBoundingClientRect();
		return {
			top: banner?.top,
			left: banner?.left,
			sideways: document.documentElement.scrollWidth - window.innerWidth,
		};
	});
	expect(edges).toMatchObject({ top: 0, left: 0, sideways: 0 });
});

function expectClear(ctx: Ctx) {
	expect(ctx.clearance?.length).toBeGreaterThan(0);
	for (const { where, checked, offenders } of ctx.clearance ?? []) {
		expect(checked, `${where} has content to check`).toBeGreaterThan(0);
		expect(offenders, where).toEqual([]);
	}
}
