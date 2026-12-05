import { PhotoTypeSchema } from '#lib/features/panels/contracts/createPanelImage.ts';

/**
 * The longest side a photo is sent at. A phone photo is several MB as a data URL, and the
 * request body is capped at about 4.5 MB on Vercel; the model draws at a far smaller size.
 */
const MAX_SIDE = 1024;
const JPEG_QUALITY = 0.85;

/**
 * The photo as a JPEG data URL, scaled down to fit `MAX_SIDE`. Undefined when the file is
 * not a PNG, JPEG or WebP, or can't be decoded (a corrupt file), so the caller refuses it.
 */
export async function scalePhoto(file: File): Promise<string | undefined> {
	if (!PhotoTypeSchema.safeParse(file.type).success) {
		return undefined;
	}

	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		return undefined;
	}

	try {
		const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		const context = canvas.getContext('2d');
		if (!context) {
			return undefined;
		}
		// JPEG has no transparency: fill first, or a transparent PNG would come out black.
		context.fillStyle = 'white';
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
	} finally {
		bitmap.close();
	}
}
