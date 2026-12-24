import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Ref } from 'effect';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import type { Comic } from '#lib/types/comic.ts';
import { ComicRepository } from '../comic-repository';
import { ComicPersistence, ComicStorageError } from '../comic-persistence';
import { saveNewComic } from './save-new-comic';

const PICTURE = 'UklGRg=='; // "RIFF" in base64: any bytes will do for the store.

const made: Comic = {
	id: '6f7e1c2a-3b4d-4e5f-8a9b-0c1d2e3f4a5b',
	title: 'The lantern',
	style: 'anime',
	imageFormat: 'portrait',
	characters: [],
	panels: [],
	cover: { alt: 'A fox', portrait: { src: PICTURE, width: 1024, height: 1536 } },
};

/** An empty library whose writes are kept in `saved`, or fail. */
function setup(options: { failWrites?: boolean } = {}) {
	return Effect.gen(function* () {
		const saved = yield* Ref.make<ReadonlyArray<Comic>>([]);
		const persistence = Layer.succeed(
			ComicPersistence,
			ComicPersistence.of({
				load: Effect.succeed([]),
				save: (comics) =>
					options.failWrites
						? Effect.fail(new ComicStorageError({ operation: 'write' }))
						: Ref.set(saved, comics),
			}),
		);
		const ids = Layer.succeed(Ids, Ids.of({ next: Effect.succeed('stored-cover.webp') }));
		const layer = Layer.mergeAll(
			AssetStore.layerMemory.pipe(Layer.provide(ids)),
			ComicRepository.layer.pipe(Layer.provide(persistence)),
		);
		return { saved, layer };
	});
}

const files = Effect.flatMap(AssetStore, (store) => store.list);

describe('saving a new comic (REQ-025)', () => {
	it.effect('stores the cover in OPFS and adds the comic with the stored name, in one write', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			const stored = yield* Effect.gen(function* () {
				yield* saveNewComic(made);
				return yield* files;
			}).pipe(Effect.provide(layer));
			const [comic] = yield* Ref.get(saved);
			assert.deepStrictEqual(stored.length, 1);
			assert.strictEqual(comic?.cover?.portrait?.src, stored[0]);
			assert.strictEqual(comic?.title, 'The lantern');
		}),
	);

	it.effect('deletes the stored cover when the library write fails', () =>
		Effect.gen(function* () {
			const { layer } = yield* setup({ failWrites: true });
			const { error, left } = yield* Effect.gen(function* () {
				const error = yield* Effect.flip(saveNewComic(made));
				return { error, left: yield* files };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'ComicStorageError');
			assert.deepStrictEqual(left, []);
		}),
	);

	it.effect('a cover that isn\u2019t base64 stores nothing and adds no comic', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			const broken = {
				...made,
				cover: { alt: 'A fox', portrait: { src: 'not base64!', width: 1, height: 1 } },
			};
			const error = yield* Effect.flip(saveNewComic(broken)).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'UnreadableImageError');
			assert.deepStrictEqual(yield* Ref.get(saved), []);
		}),
	);
});
