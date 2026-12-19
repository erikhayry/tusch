// Photos attached in the Generate drawer, made ready to send once (REQ-354): never stored.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { ImageCrop } from '#lib/client/crop.ts';

/** The longest side a photo is sent with, so a request stays far under Vercel's 4.5 MB. */
const PHOTO_SIDE = 1536;

/** The file isn't a picture the browser can read. */
export class PreparePhotoFailure extends Schema.TaggedError<PreparePhotoFailure>()(
	'PreparePhotoFailure',
	{},
) {}

/** Scales each photo down and gives it back as a data URL, to show and to send (REQ-354-6). */
export class PreparePhoto extends Command.Service<PreparePhoto>()('tusch/panels/PreparePhoto', {
	args: { files: Schema.Array(Schema.instanceOf(File)) },
	success: Schema.Struct({ dataUrls: Schema.Array(Schema.String) }),
	error: PreparePhotoFailure,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const cropper = yield* ImageCrop;
			// A file the browser can't read fails the whole batch, so none is half-attached (REQ-551-1).
			const scale = Effect.fn('scalePhoto')(function* (file: File) {
				const { blob } = yield* cropper.fit(file, () => ({
					width: PHOTO_SIDE,
					height: PHOTO_SIDE,
				}));
				const bytes = new Uint8Array(yield* Effect.promise(() => blob.arrayBuffer()));
				const base64 = yield* Schema.encodeEffect(Schema.Uint8ArrayFromBase64)(bytes);
				return `data:image/webp;base64,${base64}`;
			});
			return ({ files }) =>
				Effect.forEach(files, scale).pipe(
					Effect.map((dataUrls) => ({ dataUrls })),
					Effect.mapError(() => new PreparePhotoFailure()),
				);
		}),
	);
}
