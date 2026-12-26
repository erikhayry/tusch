/**
 * Brings a generated image down to the swatch file the style cards expect: 640 × 480
 * WebP, cropped to the middle (CreateComicForm reserves a 4:3 box for it). The image
 * model returns 1536 × 1024 at 1–3 MB, which the create page would load 19 times.
 *
 * It draws in Playwright's Chromium, already installed for the E2E tests, since
 * Node has no image codec of its own.
 */
import { chromium } from '@playwright/test';

const WIDTH = 640;
const HEIGHT = 480;
const QUALITY = 0.82;

/** Starts one browser for a run; call `close()` when done. */
export async function openSwatchResizer() {
	const browser = await chromium.launch();
	const page = await browser.newPage();

	/** @param {Buffer} bytes Any image Chromium decodes. @returns {Promise<Buffer>} WebP. */
	async function resize(bytes) {
		const base64 = await page.evaluate(
			async ({ input, width, height, quality }) => {
				const blob = await (await fetch(`data:application/octet-stream;base64,${input}`)).blob();
				const image = await createImageBitmap(blob);
				// Cover: scale until both sides fill the box, then cut the overflow evenly.
				const scale = Math.max(width / image.width, height / image.height);
				const w = image.width * scale;
				const h = image.height * scale;
				const canvas = new OffscreenCanvas(width, height);
				const context = canvas.getContext('2d');
				if (!context) {
					throw new Error('no 2D canvas');
				}
				context.imageSmoothingQuality = 'high';
				context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
				const out = await canvas.convertToBlob({ type: 'image/webp', quality });
				const buffer = new Uint8Array(await out.arrayBuffer());
				let binary = '';
				for (const byte of buffer) {
					binary += String.fromCodePoint(byte);
				}
				return btoa(binary);
			},
			{ input: bytes.toString('base64'), width: WIDTH, height: HEIGHT, quality: QUALITY },
		);
		return Buffer.from(base64, 'base64');
	}

	return { resize, close: () => browser.close() };
}
