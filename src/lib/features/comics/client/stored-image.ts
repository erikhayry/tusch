// An image the comic refers to, as an address the page can show. Stored images live in
// OPFS by name; a name starting with `/` is a bundled file, already an address
// (docs/rules/architecture.md, "Storage").
//
// A stored image may also be asked for as its small copy (#902), which stands in blurred
// until the full image is wanted. A copy is kept beside each image, so one that is missing
// (an older comic, or a browser that lost it) is made from the full image as it is read.
import { Effect, Schema } from 'effect';
import { Query } from 'effect/ui';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { smallCopyOf } from '#lib/client/assets/small-copy.ts';

export class StoredImageMissing extends Schema.TaggedError<StoredImageMissing>()(
	'StoredImageMissing',
	{},
) {}

/** The address to show, and whether it is the small copy rather than the full image. */
export const StoredImageAddress = Schema.Struct({ url: Schema.String, small: Schema.Boolean });

export class StoredImageUrl extends Query.Service<StoredImageUrl>()('tusch/comics/StoredImageUrl', {
	args: { src: Schema.String, small: Schema.Boolean },
	success: StoredImageAddress,
	error: StoredImageMissing,
	// A stored file never changes under its name: a new image gets a new name.
	staleTime: 'Infinity',
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const assets = yield* AssetStore;
			type Address = Schema.Schema.Type<typeof StoredImageAddress>;
			const full = (src: string): Effect.Effect<Address, StoredImageMissing> =>
				Effect.gen(function* () {
					const blob = yield* assets
						.read(src)
						.pipe(Effect.mapError(() => new StoredImageMissing()));
					// The copy is made in the background: the page shows the full image now.
					yield* Effect.forkDetach(Effect.ignore(assets.ensureSmallCopy(src)));
					return { url: URL.createObjectURL(blob), small: false };
				});
			return ({ src, small }): Effect.Effect<Address, StoredImageMissing> => {
				// A bundled file or a picture the downloaded file holds is an address already.
				if (src.startsWith('/') || src.startsWith('data:')) {
					return Effect.succeed({ url: src, small: false });
				}
				if (!small) {
					return full(src);
				}
				return assets.read(smallCopyOf(src)).pipe(
					Effect.map((blob): Address => ({ url: URL.createObjectURL(blob), small: true })),
					Effect.catch(() => full(src)),
				);
			};
		}),
	);
}
