import { Context, Effect, Layer, Schema } from 'effect';

/** The browser couldn't read the picture or draw the crop. */
export class CropError extends Schema.TaggedError<CropError>()('CropError', {}) {}

/** A box in an image's pixels, as the AI drew it. */
type Box = {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
};

/** A picture's size in pixels. */
export type Size = { readonly width: number; readonly height: number };

/** A picture scaled to fit its limits, as WebP. */
export type Scaled = Size & { readonly blob: Blob };

/** Whole pixels, at least one wide: the AI's boxes can be fractional or empty. */
const pixels = (value: number) => Math.max(1, Math.round(value));

/**
 * Cuts a box out of a picture, such as a character's head from a panel image, and scales a
 * picture the user chose down to fit (REQ-584-6, REQ-354-6). A file the browser can't read
 * as a picture fails with `CropError`.
 */
export class ImageCrop extends Context.Service<
	ImageCrop,
	{
		readonly crop: (source: Blob, box: Box) => Effect.Effect<Blob, CropError>;
		/** Scales `source` down to fit inside the limit `limitFor` gives for its size; never up. */
		readonly fit: (
			source: Blob,
			limitFor: (size: Size) => Size,
		) => Effect.Effect<Scaled, CropError>;
	}
>()('tusch/client/ImageCrop') {
	static readonly layer = Layer.succeed(
		ImageCrop,
		ImageCrop.of({
			crop: (source, box) =>
				Effect.tryPromise({
					try: async () => {
						const [width, height] = [pixels(box.width), pixels(box.height)];
						const bitmap = await createImageBitmap(
							source,
							Math.round(box.x),
							Math.round(box.y),
							width,
							height,
						);
						const canvas = new OffscreenCanvas(width, height);
						canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
						bitmap.close();
						return canvas.convertToBlob({ type: 'image/webp' });
					},
					catch: () => new CropError(),
				}),
			fit: (source, limitFor) =>
				Effect.tryPromise({
					try: async () => {
						const bitmap = await createImageBitmap(source);
						const limit = limitFor({ width: bitmap.width, height: bitmap.height });
						const scale = Math.min(1, limit.width / bitmap.width, limit.height / bitmap.height);
						const [width, height] = [pixels(bitmap.width * scale), pixels(bitmap.height * scale)];
						const canvas = new OffscreenCanvas(width, height);
						canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
						bitmap.close();
						const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
						return { blob, width, height };
					},
					catch: () => new CropError(),
				}),
		}),
	);
}
