import type { Page } from '@playwright/test';

export type PhotoFile = { name: string; mimeType: string; buffer: Buffer };

/**
 * A PNG drawn in the browser (no image library here). `noisy` fills it with random
 * blocks, which PNG can't compress, so a large one is bigger than any request body limit.
 */
export async function photoPng(
	page: Page,
	{ width, height, noisy = false }: { width: number; height: number; noisy?: boolean },
): Promise<PhotoFile> {
	const base64 = await page.evaluate(
		async ({ width, height, noisy }) => {
			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const context = canvas.getContext('2d');
			if (!context) {
				throw new Error('No 2d canvas');
			}
			if (noisy) {
				const block = 3;
				const data = context.createImageData(width, height);
				for (let y = 0; y < height; y += block) {
					for (let x = 0; x < width; x += block) {
						const colour = [Math.random() * 256, Math.random() * 256, Math.random() * 256];
						for (let dy = 0; dy < block && y + dy < height; dy++) {
							for (let dx = 0; dx < block && x + dx < width; dx++) {
								const at = ((y + dy) * width + x + dx) * 4;
								data.data.set([colour[0], colour[1], colour[2], 255], at);
							}
						}
					}
				}
				context.putImageData(data, 0, 0);
			} else {
				const gradient = context.createLinearGradient(0, 0, width, height);
				gradient.addColorStop(0, 'crimson');
				gradient.addColorStop(1, 'navy');
				context.fillStyle = gradient;
				context.fillRect(0, 0, width, height);
			}
			const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
			if (!blob) {
				throw new Error('Could not encode the PNG');
			}
			const bytes = new Uint8Array(await blob.arrayBuffer());
			let binary = '';
			for (let i = 0; i < bytes.length; i += 0x8000) {
				binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
			}
			return btoa(binary);
		},
		{ width, height, noisy },
	);
	return { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

/** A file with the PNG name and type but no image in it. */
export function corruptPng(): PhotoFile {
	return { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') };
}

export function textFile(): PhotoFile {
	return { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('just some notes') };
}
