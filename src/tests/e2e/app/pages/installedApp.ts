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
	/** Share of the pixels that are the mark's colour (the "T") and the ground's (white). */
	share: { mark: number; ground: number };
	/** The mark's box as a fraction of the icon: left, top, right, bottom. */
	mark: [number, number, number, number] | null;
	/** Whether the corners and edge middles are the ground's colour (the full-bleed icon). */
	groundToEdges: boolean;
};

type Palette = { mark: Rgb; ground: Rgb };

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
			const count = { mark: 0, ground: 0 };
			let box: [number, number, number, number] | null = null;
			for (let y = 0; y < side; y++) {
				for (let x = 0; x < side; x++) {
					if (is(x, y, palette.ground)) {
						count.ground++;
					}
					if (!is(x, y, palette.mark)) {
						continue;
					}
					count.mark++;
					box = box
						? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]
						: [x, y, x, y];
				}
			}
			const middle = side / 2;
			const total = side * side;
			return {
				src: entry.src,
				stated:
					entry.sizes && /^\d+x\d+$/.test(entry.sizes) ? Number(entry.sizes.split('x')[0]) : null,
				maskable: entry.maskable,
				width: image.naturalWidth,
				height: image.naturalHeight,
				type,
				share: { mark: count.mark / total, ground: count.ground / total },
				mark: box && [box[0] / side, box[1] / side, (box[2] + 1) / side, (box[3] + 1) / side],
				groundToEdges: [
					[0, 0],
					[side - 1, 0],
					[0, side - 1],
					[side - 1, side - 1],
					[middle, 0],
					[middle, side - 1],
					[0, middle],
					[side - 1, middle],
				].every(([x, y]) => is(x!, y!, palette.ground)),
			} satisfies IconReading;
		},
		{ entry, palette },
	);
}

/**
 * Every icon the app offers: the manifest's, the home-screen icon and the tab's. The mark is
 * the light scheme's text colour and the ground its background, as the wordmark is drawn.
 */
export async function readIcons(page: Page): Promise<IconReading[]> {
	const { manifest, manifestUrl, appleIcons, tabIcons } = await head(page);
	await page.emulateMedia({ colorScheme: 'light' });
	const palette = { mark: await token(page, '--on-paper'), ground: await token(page, '--paper') };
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

/** The top bar's own background: the colour the browser's bar must match (REQ-479-4). */
export async function headerColour(page: Page): Promise<Rgb> {
	const background = await new HeaderPage(page).topBar.evaluate(
		(element) => getComputedStyle(element).backgroundColor,
	);
	return toRgb(page, background);
}

/**
 * Where the "T" is in a picture, as fractions of it, and whether its corners are the ground:
 * a screenshot or a launch picture, whatever its scale. `shrink` draws it that many times smaller first.
 */
export function markOf(
	page: Page,
	png: Buffer,
	{ ground, mark }: { readonly ground: string; readonly mark: string },
	shrink = 1,
) {
	return page.evaluate(
		async ({ base64, ground, mark, shrink }) => {
			const image = new Image();
			image.src = `data:image/png;base64,${base64}`;
			await image.decode();
			const [width, height] = [image.naturalWidth / shrink, image.naturalHeight / shrink];
			const context = new OffscreenCanvas(width, height).getContext('2d')!;
			context.drawImage(image, 0, 0, width, height);
			const { data } = context.getImageData(0, 0, width, height);
			const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
			const [wanted, behind] = [rgb(mark), rgb(ground)];
			const is = (at: number, colour: number[]) =>
				Math.abs(data[at]! - colour[0]!) <= 40 &&
				Math.abs(data[at + 1]! - colour[1]!) <= 40 &&
				Math.abs(data[at + 2]! - colour[2]!) <= 40;
			// Millions of pixels, for dozens of pictures: plain loops, no lists.
			let [left, top, right, bottom] = [width, height, 0, 0];
			for (let y = 0; y < height; y++) {
				for (let x = 0; x < width; x++) {
					if (is((y * width + x) * 4, wanted)) {
						left = Math.min(left, x);
						top = Math.min(top, y);
						right = Math.max(right, x + 1);
						bottom = Math.max(bottom, y + 1);
					}
				}
			}
			const corners = [0, width - 1, (height - 1) * width, height * width - 1];
			return {
				width: image.naturalWidth,
				height: image.naturalHeight,
				box: [left / width, top / height, right / width, bottom / height] as const,
				groundToEdges: corners.every((corner) => is(corner * 4, behind)),
			};
		},
		{ base64: png.toString('base64'), ground, mark, shrink },
	);
}
