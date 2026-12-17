// The reads below run in the page (`page.evaluate`), outside Effect: they fetch the manifest
// and the icons the way the browser and the phone do, so the global `fetch` is the point.
// @effect-diagnostics effect/globalFetch:off
import type { Page } from '@playwright/test';
import { HeaderPage } from './headerPage';

export type Rgb = [number, number, number];

/** What the browser and the phone read: the head's tags and the manifest. */
export function head(page: Page) {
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
			themeColor: attribute('meta[name="theme-color"]', 'content'),
			title: attribute('meta[name="apple-mobile-web-app-title"]', 'content'),
			capable: attribute('meta[name="mobile-web-app-capable"]', 'content'),
			appleIcons: links('link[rel="apple-touch-icon"]'),
			tabIcons: links('link[rel~="icon"]'),
		};
	});
}

/** Any CSS colour (the tokens' OKLCH, a hex) as sRGB, through a canvas. */
export function toRgb(page: Page, colour: string): Promise<Rgb> {
	return page.evaluate((css) => {
		const context = document.createElement('canvas').getContext('2d')!;
		context.fillStyle = '#000';
		context.fillStyle = css;
		context.fillRect(0, 0, 1, 1);
		const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
		return [r, g, b] as Rgb;
	}, colour);
}

/** A colour role's value in the scheme the page shows now, read from an element that uses it. */
export async function token(page: Page, name: string): Promise<Rgb> {
	const value = await page.evaluate((variable) => {
		const probe = document.createElement('div');
		probe.style.color = `var(${variable})`;
		document.body.append(probe);
		const colour = getComputedStyle(probe).color;
		probe.remove();
		return colour;
	}, name);
	return toRgb(page, value);
}

export function near(a: Rgb, b: Rgb, tolerance = 12) {
	return a.every((channel, index) => Math.abs(channel - b[index]!) <= tolerance);
}

export type IconReading = {
	src: string;
	/** The size the manifest or the tag states, when it states one. */
	stated: number | null;
	maskable: boolean;
	width: number;
	height: number;
	type: string;
	/** Share of the pixels that are each colour. */
	share: { red: number; yellow: number; ink: number };
	/** The red pixels' box as a fraction of the icon: left, top, right, bottom. */
	red: [number, number, number, number] | null;
	/** Whether an ink pixel sits just inside each edge's middle. */
	inkOnEdges: boolean;
	/** Whether the corners and edge middles are yellow (the full-bleed icon). */
	yellowToEdges: boolean;
};

type Palette = { red: Rgb; yellow: Rgb; ink: Rgb };

/** Draws one icon on a canvas and measures its colours. */
function readIcon(
	page: Page,
	entry: { src: string; sizes: string | null; maskable: boolean },
	palette: Palette,
): Promise<IconReading> {
	return page.evaluate(
		async ({ entry, palette }) => {
			const response = await fetch(entry.src);
			const type = response.headers.get('content-type') ?? '';
			const image = new Image();
			image.src = URL.createObjectURL(await response.blob());
			await image.decode();
			const side = 96;
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = side;
			const context = canvas.getContext('2d')!;
			context.drawImage(image, 0, 0, side, side);
			const { data } = context.getImageData(0, 0, side, side);
			const is = (x: number, y: number, colour: number[]) =>
				[0, 1, 2].every((i) => Math.abs(data[(y * side + x) * 4 + i]! - colour[i]!) <= 40);
			const count = { red: 0, yellow: 0, ink: 0 };
			let box: [number, number, number, number] | null = null;
			for (let y = 0; y < side; y++) {
				for (let x = 0; x < side; x++) {
					for (const key of ['red', 'yellow', 'ink'] as const) {
						if (!is(x, y, palette[key])) {
							continue;
						}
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
			const middle = side / 2;
			const inward = [1, 2, 3, 4, 5, 6];
			const total = side * side;
			return {
				src: entry.src,
				stated:
					entry.sizes && /^\d+x\d+$/.test(entry.sizes) ? Number(entry.sizes.split('x')[0]) : null,
				maskable: entry.maskable,
				width: image.naturalWidth,
				height: image.naturalHeight,
				type,
				share: { red: count.red / total, yellow: count.yellow / total, ink: count.ink / total },
				red: box && [box[0] / side, box[1] / side, (box[2] + 1) / side, (box[3] + 1) / side],
				inkOnEdges: [
					inward.some((d) => is(middle, d, palette.ink)),
					inward.some((d) => is(middle, side - 1 - d, palette.ink)),
					inward.some((d) => is(d, middle, palette.ink)),
					inward.some((d) => is(side - 1 - d, middle, palette.ink)),
				].every(Boolean),
				yellowToEdges: [
					[0, 0],
					[side - 1, 0],
					[0, side - 1],
					[side - 1, side - 1],
					[middle, 0],
					[middle, side - 1],
					[0, middle],
					[side - 1, middle],
				].every(([x, y]) => is(x!, y!, palette.yellow)),
			} satisfies IconReading;
		},
		{ entry, palette },
	);
}

/** Every icon the app offers: the manifest's, the home-screen icon and the tab's. */
export async function readIcons(page: Page): Promise<IconReading[]> {
	const { manifest, manifestUrl, appleIcons, tabIcons } = await head(page);
	const palette = {
		red: await token(page, '--primary'),
		yellow: await token(page, '--secondary'),
		ink: await token(page, '--border'),
	};
	const manifestBase = new URL(manifestUrl ?? '/', page.url());
	const entries = [
		...(manifest?.icons ?? []).map((icon: { src: string; sizes?: string; purpose?: string }) => ({
			src: new URL(icon.src, manifestBase).href,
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
		readings.push(await readIcon(page, entry, palette));
	}
	return readings;
}

/** The header's own background: the colour the browser's bar must match (REQ-479-4). */
export async function headerColour(page: Page): Promise<Rgb> {
	const background = await new HeaderPage(page).banner.evaluate(
		(element) => getComputedStyle(element).backgroundColor,
	);
	return toRgb(page, background);
}
