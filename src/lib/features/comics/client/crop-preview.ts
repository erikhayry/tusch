// A character's head cut from a panel image in the browser, for a crop that was never stored
// (REQ-014, REQ-472-3). Nothing is written: it is only shown.
import { Effect, Schema } from 'effect';
import { HttpClient } from 'effect/http';
import { Query } from 'effect/ui';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { ImageCrop } from '#lib/client/crop.ts';

export class CropPreviewMissing extends Schema.TaggedError<CropPreviewMissing>()(
	'CropPreviewMissing',
	{},
) {}

export class CropPreviewUrl extends Query.Service<CropPreviewUrl>()('tusch/comics/CropPreviewUrl', {
	args: {
		src: Schema.String,
		x: Schema.Number,
		y: Schema.Number,
		width: Schema.Number,
		height: Schema.Number,
	},
	success: Schema.String,
	error: CropPreviewMissing,
	// A panel image never changes under its name, so neither does a box cut from it.
	staleTime: 'Infinity',
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const assets = yield* AssetStore;
			const crop = yield* ImageCrop;
			const http = yield* HttpClient.HttpClient;
			// A name starting with `/` is a bundled file, read from the app's origin; any other is
			// a stored file (docs/rules/architecture.md, "Storage").
			const missing = () => new CropPreviewMissing();
			const read = (src: string): Effect.Effect<Blob, CropPreviewMissing> =>
				src.startsWith('/')
					? http.get(new URL(src, location.origin)).pipe(
							Effect.flatMap((response) => response.arrayBuffer),
							Effect.map((bytes) => new Blob([bytes])),
							Effect.mapError(missing),
						)
					: assets.read(src).pipe(Effect.mapError(missing));
			return ({ src, x, y, width, height }) =>
				read(src).pipe(
					Effect.flatMap((blob) => crop.crop(blob, { x, y, width, height })),
					Effect.map((blob) => URL.createObjectURL(blob)),
					Effect.mapError(() => new CropPreviewMissing()),
				);
		}),
	);
}
