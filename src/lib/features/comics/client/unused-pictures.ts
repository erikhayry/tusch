// Removes the picture files that no comic and no saved style refers to (#1100). A save cut short
// by a reload leaves its files behind, and nothing else removes them. The sweep runs under the
// pictures' lock, so it never takes a picture another tab is saving. It reads the stored comics
// and styles itself, and removes nothing unless every one of them could be read whole, since a
// comic or style it can't read may name a file.
import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { imageOf } from '#lib/client/assets/small-copy.ts';
import type { Comic } from '#lib/types/comic.ts';
import { assetIdsOf } from './asset-ids';
import { COMICS_KEY, INVALID_COMICS_KEY, decodeComicSnapshot } from './comic-persistence';
import { readWholeSavedStyles } from './saved-style-store';

const comicsIn = (raw: string | undefined): Effect.Effect<ReadonlyArray<Comic>, unknown> =>
	raw === undefined
		? Effect.succeed([])
		: decodeComicSnapshot(raw).pipe(Effect.map(({ comics }) => comics));

/**
 * The pictures the stored comics and saved styles refer to, or none when any of them can't be
 * read whole. A library kept aside as invalid (REQ-026) counts as unreadable: the app starts with
 * none, and would see every picture as unused.
 */
const referencedPictures = Effect.gen(function* () {
	const store = yield* KeyValueStore.KeyValueStore;
	// In this order: another tab that sets the comics aside writes the copy first and empties
	// `comics_db` after it, so whoever reads the empty comics finds the copy.
	const raw = yield* Effect.option(store.get(COMICS_KEY));
	const invalid = yield* Effect.option(store.get(INVALID_COMICS_KEY));
	if (Option.isNone(invalid) || invalid.value !== undefined || Option.isNone(raw)) {
		return Option.none<ReadonlySet<string>>();
	}
	const comics = yield* Effect.option(comicsIn(raw.value));
	const styles = yield* Effect.option(readWholeSavedStyles);
	if (Option.isNone(comics) || Option.isNone(styles)) {
		return Option.none<ReadonlySet<string>>();
	}
	const pictures = styles.value.flatMap(({ picture }) => (picture === undefined ? [] : [picture]));
	return Option.some<ReadonlySet<string>>(new Set([...assetIdsOf(comics.value), ...pictures]));
});

/** Removes every picture file nothing refers to (#1100). Nothing is left to fail: a log says why. */
export const sweepUnusedPictures = Effect.gen(function* () {
	const assets = yield* AssetStore;
	yield* assets
		.exclusive(
			Effect.gen(function* () {
				const referenced = yield* referencedPictures;
				if (Option.isNone(referenced)) {
					yield* Effect.logWarning(
						'Left the pictures alone: a saved comic or style could not be read whole',
					);
					return;
				}
				// A small copy is kept or removed with the picture it belongs to (`remove` takes both).
				const unused = new Set(
					(yield* assets.list)
						.filter((name) => name.endsWith('.webp'))
						.map(imageOf)
						.filter((name) => !referenced.value.has(name)),
				);
				yield* Effect.forEach(
					unused,
					(name) =>
						assets
							.remove(name)
							.pipe(
								Effect.catchTag('AssetStorageError', () =>
									Effect.logWarning(`Could not delete the unused picture ${name}`),
								),
							),
					{ concurrency: 'unbounded', discard: true },
				);
			}),
		)
		.pipe(
			Effect.catchTag('AssetStorageError', () =>
				Effect.logWarning('Could not sweep the unused pictures'),
			),
		);
});
