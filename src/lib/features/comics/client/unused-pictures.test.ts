import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import type { Comic } from '#lib/types/comic.ts';
import { SAVED_STYLES_STORAGE_KEY } from '../contracts/saved-style.ts';
import { COMICS_KEY, INVALID_COMICS_KEY, encodeComicSnapshot } from './comic-persistence';
import { sweepUnusedPictures } from './unused-pictures';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];

const DESCRIPTION = 'Moody 90s neon cyberpunk, with bold ink outlines and soft light';
const image = (src: string) => ({ portrait: { src, width: 512, height: 768 }, alt: 'A cover' });
const picture = () => new Blob(['a picture']);

const ids = Layer.effect(
	Ids,
	Effect.sync(() => {
		let n = 0;
		return Ids.of({ next: Effect.sync(() => `pic-${++n}`) });
	}),
);

const layer = Layer.mergeAll(AssetStore.layerMemory, KeyValueStore.layerMemory).pipe(
	Layer.provideMerge(ids),
);

/** Keeps one picture nothing refers to, writes `storage`, sweeps, and says what is left. */
const sweepWith = (storage: Record<string, string>) =>
	Effect.gen(function* () {
		const assets = yield* AssetStore;
		const kv = yield* KeyValueStore.KeyValueStore;
		const loose = yield* assets.put(picture());
		for (const [key, value] of Object.entries(storage)) {
			yield* kv.set(key, value);
		}
		yield* sweepUnusedPictures;
		return { loose, left: yield* assets.list };
	}).pipe(Effect.provide(layer));

describe('the sweep for unused pictures (#1100)', () => {
	it.effect(
		'REQ-1100-1: removes a picture no comic or saved style uses, and keeps the others',
		() =>
			Effect.gen(function* () {
				const assets = yield* AssetStore;
				const kv = yield* KeyValueStore.KeyValueStore;
				const cover = yield* assets.put(picture());
				const styled = yield* assets.put(picture());
				const loose = yield* assets.put(picture());
				yield* kv.set(
					COMICS_KEY,
					yield* encodeComicSnapshot([{ ...example, cover: image(cover) } as Comic]),
				);
				yield* kv.set(
					SAVED_STYLES_STORAGE_KEY,
					JSON.stringify([
						{ id: 'style-1', name: 'Neon', description: DESCRIPTION, picture: styled },
					]),
				);
				yield* sweepUnusedPictures;
				const left = yield* assets.list;
				assert.isFalse(left.includes(loose));
				assert.deepStrictEqual([...left].sort(), [cover, styled].sort());
			}).pipe(Effect.provide(layer)),
	);

	it.effect('REQ-1100-3: keeps every picture while the saved comics can not be read', () =>
		Effect.gen(function* () {
			const { loose, left } = yield* sweepWith({ [COMICS_KEY]: '{ not json' });
			assert.include(left, loose);
		}),
	);

	it.effect('REQ-1100-3: keeps every picture while a library kept aside as invalid is there', () =>
		Effect.gen(function* () {
			const { loose, left } = yield* sweepWith({ [INVALID_COMICS_KEY]: '{ not json' });
			assert.include(left, loose);
		}),
	);

	it.effect(
		'REQ-1100-3: keeps every picture when another tab sets the comics aside meanwhile',
		() =>
			Effect.gen(function* () {
				const assets = yield* AssetStore;
				const kv = yield* KeyValueStore.KeyValueStore;
				const loose = yield* assets.put(picture());
				yield* kv.set(COMICS_KEY, '{ not json');
				// What `ComicPersistence.load` does in the other tab, just after this one's first read.
				let reads = 0;
				const otherTab = Effect.gen(function* () {
					yield* kv.set(INVALID_COMICS_KEY, '{ not json');
					yield* kv.set(COMICS_KEY, yield* encodeComicSnapshot([]));
				});
				yield* sweepUnusedPictures.pipe(
					Effect.provideService(KeyValueStore.KeyValueStore, {
						...kv,
						get: (key: string) =>
							Effect.tap(kv.get(key), () => (reads++ === 0 ? otherTab : Effect.void)),
					}),
				);
				assert.include(yield* assets.list, loose);
			}).pipe(Effect.provide(layer)),
	);

	it.effect('REQ-1100-3: keeps every picture while the saved styles can not be read', () =>
		Effect.gen(function* () {
			const { loose, left } = yield* sweepWith({ [SAVED_STYLES_STORAGE_KEY]: '{ not json' });
			assert.include(left, loose);
		}),
	);

	it.effect('REQ-1100-3: keeps every picture while one saved style does not decode', () =>
		Effect.gen(function* () {
			const broken = JSON.stringify([
				{ id: 'broken', name: '', description: 7, picture: 'x.webp' },
			]);
			const { loose, left } = yield* sweepWith({ [SAVED_STYLES_STORAGE_KEY]: broken });
			assert.include(left, loose);
		}),
	);
});
