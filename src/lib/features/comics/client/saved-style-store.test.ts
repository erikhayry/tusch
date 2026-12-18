import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import { SAVED_STYLES_STORAGE_KEY } from '../contracts/saved-style.ts';
import { deleteStyle, readSavedStyles, saveStyle } from './saved-style-store';

const DESCRIPTION = 'Moody 90s neon cyberpunk, with bold ink outlines and soft light';
/** One white pixel's WebP bytes, base64, as the server sends a picture. */
const PICTURE = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

const ids = Layer.effect(
	Ids,
	Effect.sync(() => {
		let n = 0;
		return Ids.of({ next: Effect.sync(() => `id-${++n}`) });
	}),
);

const setup = (options: { readonly failWrites?: boolean } = {}) =>
	Layer.mergeAll(
		AssetStore.layerMemory,
		options.failWrites
			? Layer.effect(
					KeyValueStore.KeyValueStore,
					Effect.map(KeyValueStore.KeyValueStore, (store) =>
						KeyValueStore.KeyValueStore.of({
							...store,
							set: (key) =>
								Effect.fail(
									new KeyValueStore.KeyValueStoreError({ message: 'full', method: 'set', key }),
								),
						}),
					),
				).pipe(Layer.provide(KeyValueStore.layerMemory))
			: KeyValueStore.layerMemory,
	).pipe(Layer.provideMerge(ids));

const files = Effect.flatMap(AssetStore, (store) => store.list);
const stored = Effect.flatMap(KeyValueStore.KeyValueStore, (store) =>
	store.get(SAVED_STYLES_STORAGE_KEY),
);

describe('saved styles (REQ-604)', () => {
	it.effect('reads the styles v1 saved, leaving out one that does not decode', () =>
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			yield* store.set(
				SAVED_STYLES_STORAGE_KEY,
				JSON.stringify([
					{ id: 'a', name: 'Neon', description: DESCRIPTION, picture: 'a.webp' },
					{ id: 'b', name: '', description: 'short' },
					{ id: 'c', name: 'Plain', description: DESCRIPTION },
				]),
			);
			const styles = yield* readSavedStyles;
			assert.deepStrictEqual(
				styles.map(({ id }) => id),
				['a', 'c'],
			);
		}).pipe(Effect.provide(setup())),
	);

	it.effect('reads an unreadable list as none', () =>
		Effect.gen(function* () {
			yield* Effect.flatMap(KeyValueStore.KeyValueStore, (store) =>
				store.set(SAVED_STYLES_STORAGE_KEY, '{not json'),
			);
			assert.deepStrictEqual(yield* readSavedStyles, []);
		}).pipe(Effect.provide(setup())),
	);

	it.effect('REQ-604-1, REQ-604-4: saves a style with its picture, and deletes both', () =>
		Effect.gen(function* () {
			const id = yield* saveStyle({ name: 'Neon', description: DESCRIPTION, picture: PICTURE });
			const [saved] = yield* readSavedStyles;
			assert.strictEqual(saved?.id, id);
			assert.strictEqual(saved?.name, 'Neon');
			assert.deepStrictEqual(yield* files, saved?.picture === undefined ? [] : [saved.picture]);
			yield* deleteStyle(id);
			assert.deepStrictEqual(yield* readSavedStyles, []);
			assert.deepStrictEqual(yield* files, []);
		}).pipe(Effect.provide(setup())),
	);

	it.effect('REQ-602-6: saves a style without a picture', () =>
		Effect.gen(function* () {
			yield* saveStyle({ name: 'Neon', description: DESCRIPTION });
			const [saved] = yield* readSavedStyles;
			assert.isUndefined(saved?.picture);
			assert.deepStrictEqual(yield* files, []);
		}).pipe(Effect.provide(setup())),
	);

	it.effect('a failed list write takes the picture back out', () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(
				saveStyle({ name: 'Neon', description: DESCRIPTION, picture: PICTURE }),
			);
			assert.strictEqual(error._tag, 'SavedStyleStorageError');
			assert.deepStrictEqual(yield* files, []);
			assert.isUndefined(yield* stored);
		}).pipe(Effect.provide(setup({ failWrites: true }))),
	);
});
