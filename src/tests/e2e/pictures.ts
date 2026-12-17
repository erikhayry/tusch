import type { Page } from '@playwright/test';

/** A file for a file chooser, as `setFiles` takes it. */
export type FilePayload = { name: string; mimeType: string; buffer: Buffer };

/**
 * A PNG of `width` by `height` pixels, drawn by the browser: a gradient, so scaling it down
 * makes a smaller file, as with a real photo.
 */
export async function pngFile(page: Page, width: number, height: number): Promise<FilePayload> {
	const base64 = await page.evaluate(
		async ([w, h]) => {
			const canvas = new OffscreenCanvas(w, h);
			const context = canvas.getContext('2d');
			if (context) {
				const gradient = context.createLinearGradient(0, 0, w, h);
				gradient.addColorStop(0, '#d33');
				gradient.addColorStop(1, '#3cd');
				context.fillStyle = gradient;
				context.fillRect(0, 0, w, h);
			}
			const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
			let binary = '';
			for (let i = 0; i < bytes.length; i += 0x8000) {
				binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
			}
			return btoa(binary);
		},
		[width, height],
	);
	return { name: 'picture.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

/** Files that are no usable picture (REQ-584-7, REQ-354-7), by the words a scenario uses. */
export const NOT_PICTURES: Record<string, FilePayload> = {
	'a text file': {
		name: 'notes.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from('Not a picture'),
	},
	'a corrupt PNG file': {
		name: 'broken.png',
		mimeType: 'image/png',
		buffer: Buffer.from('This is not PNG data'),
	},
};

/** "a 6000 by 4000 PNG …" gives that size; "a PNG …" a small portrait picture. */
export function sizeOf(phrase: string) {
	const [, width = '300', height = '400'] = /(\d+) by (\d+)/.exec(phrase) ?? [];
	return { width: Number(width), height: Number(height) };
}
