#!/usr/bin/env node
/**
 * Draws iOS's launch pictures (src/startup/launch-images.ts, #834) into static/launch: the
 * icon's "T" on the app's surface, exactly as the first frame shows it. Run it after a change
 * of the icon, the colours or the list; startup.feature fails until they match.
 */
import { chromium } from '@playwright/test';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const DIR = 'static/launch';
const SHADES = 16;
const vite = await createServer({
	configFile: false,
	server: { middlewareMode: true },
	optimizeDeps: { noDiscovery: true },
});
const { LAUNCH_IMAGES } = await vite.ssrLoadModule('/src/startup/launch-images.ts');
const { ICON_SIDE, STARTUP_COLOURS } = await vite.ssrLoadModule('/src/startup/startup-screen.ts');
await vite.close();

/** One PNG chunk: its length, name, data and checksum. */
function chunk(name, data) {
	const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
	const out = Buffer.alloc(body.length + 8);
	out.writeUInt32BE(data.length, 0);
	body.copy(out, 4);
	out.writeUInt32BE(crc32(body), body.length + 4);
	return out;
}

const channels = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

/** A PNG of 16 shades from the ground to the mark: `shadeAt` gives each pixel's, 0 to 15. */
function png(width, height, colours, shadeAt) {
	const [ground, mark] = [channels(colours.ground), channels(colours.mark)];
	const palette = Array.from({ length: SHADES }, (_, shade) =>
		ground.map((from, i) => Math.round(from + ((mark[i] - from) * shade) / (SHADES - 1))),
	);
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([4, 3], 8); // four bits a pixel, from the palette
	const row = 1 + Math.ceil(width / 2);
	const pixels = Buffer.alloc(row * height);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			pixels[y * row + 1 + (x >> 1)] |= shadeAt(x, y) << (x % 2 ? 0 : 4);
		}
	}
	return Buffer.concat([
		Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
		chunk('IHDR', header),
		chunk('PLTE', Buffer.from(palette.flat())),
		chunk('IDAT', deflateSync(pixels, { level: 9 })),
		chunk('IEND', Buffer.alloc(0)),
	]);
}

const [, icon] = / d="([^"]+)"/.exec(await readFile('static/icon.svg', 'utf8'));

const browser = await chromium.launch();
const page = await browser.newPage();
/** The "T" alone at each size, as how much of each pixel it covers, 0 to 15. */
const icons = new Map();
for (const ratio of new Set(LAUNCH_IMAGES.map((image) => image.ratio))) {
	const shades = await page.evaluate(
		({ side, icon, shades }) => {
			const context = new OffscreenCanvas(side, side).getContext('2d');
			context.scale(side / 512, side / 512);
			context.fill(new Path2D(icon));
			const { data } = context.getImageData(0, 0, side, side);
			return Array.from({ length: side * side }, (_, i) =>
				Math.round((data[i * 4 + 3] / 255) * (shades - 1)),
			);
		},
		{ side: ICON_SIDE * ratio, icon, shades: SHADES },
	);
	icons.set(ratio, shades);
}
await browser.close();

await rm(DIR, { recursive: true, force: true });
await mkdir(DIR, { recursive: true });
for (const { width, height, ratio, scheme, href } of LAUNCH_IMAGES) {
	const side = ICON_SIDE * ratio;
	const [left, top] = [Math.round((width - side) / 2), Math.round((height - side) / 2)];
	const shadeAt = (x, y) =>
		x >= left && x < left + side && y >= top && y < top + side
			? icons.get(ratio)[(y - top) * side + (x - left)]
			: 0;
	await writeFile(path.join('static', href), png(width, height, STARTUP_COLOURS[scheme], shadeAt));
}
console.log(`Wrote ${LAUNCH_IMAGES.length} launch pictures to ${DIR}`);
