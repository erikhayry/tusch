// The small copy of an image (#902): a low-resolution WebP kept beside the full image, as
// `<uuid>.small.webp`, so a page of images can show something at once. It is only ever shown
// blurred, so its size is a trade-off between bytes and how it looks while it stands in.
import { Effect, Schema } from 'effect';

/** The longest side of a small copy, in pixels. */
export const SMALL_COPY_SIZE = 96;

/** Why a copy couldn't be made: the browser can't decode or encode the image. */
export class SmallCopyError extends Schema.TaggedError<SmallCopyError>()('SmallCopyError', {}) {}

/** The name of the small copy kept beside a stored image: `<uuid>.webp` → `<uuid>.small.webp`. */
export const smallCopyOf = (assetId: string) => assetId.replace(/\.webp$/, '.small.webp');

/** The image a stored file belongs to: a small copy belongs to the full image beside it. */
export const imageOf = (fileName: string) => fileName.replace(/\.small\.webp$/, '.webp');

/** A small WebP copy of an image blob, scaled so its longest side is `SMALL_COPY_SIZE`. */
export const makeSmallCopy = (blob: Blob): Effect.Effect<Blob, SmallCopyError> =>
	Effect.tryPromise({
		try: async () => {
			const bitmap = await createImageBitmap(blob);
			try {
				const scale = Math.min(1, SMALL_COPY_SIZE / Math.max(bitmap.width, bitmap.height));
				const width = Math.max(1, Math.round(bitmap.width * scale));
				const height = Math.max(1, Math.round(bitmap.height * scale));
				const canvas = new OffscreenCanvas(width, height);
				const context = canvas.getContext('2d');
				if (!context) {
					throw new Error('No 2D canvas context');
				}
				context.drawImage(bitmap, 0, 0, width, height);
				return await canvas.convertToBlob({ type: 'image/webp', quality: 0.6 });
			} finally {
				bitmap.close();
			}
		},
		catch: () => new SmallCopyError(),
	});
