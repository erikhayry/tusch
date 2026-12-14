import { PhotoTypeSchema } from '#lib/features/panels/contracts/createPanelImage.ts';
import { ImageVariantEnum, type ImageVariant } from '#lib/types/index.ts';

/**
 * The longest side a photo is sent at. A phone photo is several MB as a data URL, and the
 * request body is capped at about 4.5 MB on Vercel; the model draws at a far smaller size.
 */
const MAX_SIDE = 1024;
const JPEG_QUALITY = 0.85;

/**
 * An upload is shown in the reader, so it keeps more pixels than a photo sent to the model
 * (REQ-584-6). Its file is WebP, which keeps transparency.
 */
const UPLOAD_MAX_SIDE = 1536;
const UPLOAD_WEBP_QUALITY = 0.9;

/**
 * Decodes a PNG, JPEG or WebP file and draws it scaled to fit `maxSide`. Undefined when the
 * file is another type or can't be decoded (a corrupt file), so the caller refuses it.
 */
async function drawPhoto(
	file: File,
	maxSide: number,
	background?: string,
): Promise<HTMLCanvasElement | undefined> {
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
		const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		const context = canvas.getContext('2d');
		if (!context) {
			return undefined;
		}
		if (background) {
			// JPEG has no transparency: fill first, or a transparent PNG would come out black.
			context.fillStyle = background;
			context.fillRect(0, 0, canvas.width, canvas.height);
		}
		context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		return canvas;
	} finally {
		bitmap.close();
	}
}

/**
 * The photo as a JPEG data URL, scaled down to fit `MAX_SIDE`. Undefined when the file is
 * not a PNG, JPEG or WebP, or can't be decoded (a corrupt file), so the caller refuses it.
 */
export async function scalePhoto(file: File): Promise<string | undefined> {
	const canvas = await drawPhoto(file, MAX_SIDE, 'white');
	return canvas?.toDataURL('image/jpeg', JPEG_QUALITY);
}

export type ScaledUpload = {
	blob: Blob;
	width: number;
	height: number;
	/** Taller than wide fills portrait; square and wider fill landscape (REQ-584-1). */
	variant: ImageVariant;
};

/** The user's image scaled to fit `UPLOAD_MAX_SIDE` as a WebP file. Undefined when it is not a usable image. */
export async function scaleUpload(file: File): Promise<ScaledUpload | undefined> {
	const canvas = await drawPhoto(file, UPLOAD_MAX_SIDE);
	if (!canvas) {
		return undefined;
	}

	const blob = await new Promise<Blob | null>((resolve) => {
		canvas.toBlob(resolve, 'image/webp', UPLOAD_WEBP_QUALITY);
	});
	if (!blob) {
		return undefined;
	}

	const { width, height } = canvas;
	return {
		blob,
		width,
		height,
		variant: height > width ? ImageVariantEnum.enum.portrait : ImageVariantEnum.enum.landscape,
	};
}
