// An image the comic refers to, as an address the page can show. Stored images live in
// OPFS by name; a name starting with `/` is a bundled file, already an address
// (docs/rules/architecture.md, "Storage").
import { Effect, Schema } from 'effect';
import { Query } from 'effect/ui';
import { AssetStore } from '#lib/client/assets/asset-store.ts';

export class StoredImageMissing extends Schema.TaggedError<StoredImageMissing>()(
	'StoredImageMissing',
	{},
) {}

export class StoredImageUrl extends Query.Service<StoredImageUrl>()('tusch/comics/StoredImageUrl', {
	args: { src: Schema.String },
	success: Schema.String,
	error: StoredImageMissing,
	// A stored file never changes under its name: a new image gets a new name.
	staleTime: 'Infinity',
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const assets = yield* AssetStore;
			return ({ src }) =>
				// A bundled file is an address already; so is a picture the downloaded file holds.
				src.startsWith('/') || src.startsWith('data:')
					? Effect.succeed(src)
					: assets.read(src).pipe(
							Effect.map((blob) => URL.createObjectURL(blob)),
							Effect.mapError(() => new StoredImageMissing()),
						);
		}),
	);
}
