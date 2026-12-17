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

/** Whole pixels, at least one wide: the AI's boxes can be fractional or empty. */
const pixels = (value: number) => Math.max(1, Math.round(value));

/** Cuts a box out of a picture: a character's head or whole body from a panel image. */
export class ImageCrop extends Context.Service<
	ImageCrop,
	{ readonly crop: (source: Blob, box: Box) => Effect.Effect<Blob, CropError> }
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
		}),
	);
}
