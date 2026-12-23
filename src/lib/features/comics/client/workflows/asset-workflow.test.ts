import { assert, describe, it } from '@effect/vitest';
import { Effect, Fiber, Layer, Ref } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import type { Comic } from '#lib/types/comic.ts';
import { ComicRepository } from '../comic-repository';
import { addComic, renameComic } from '../comic-commands';
import { ComicPersistence, ComicStorageError } from '../comic-persistence';
import { runAssetWorkflow } from './asset-workflow';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;
const image = (src: string) => ({ portrait: { src, width: 512, height: 768 }, alt: 'A cover' });

/** A library holding `comics`, an empty file store and ids that count up. */
function setup(comics: ReadonlyArray<Comic>, options: { failWrites?: boolean } = {}) {
	return Effect.gen(function* () {
		const counter = yield* Ref.make(0);
		const ids = Layer.succeed(
			Ids,
			Ids.of({
				next: Effect.map(
					Ref.updateAndGet(counter, (n) => n + 1),
					(n) => `file-${n}`,
				),
			}),
		);
		const persistence = Layer.succeed(
			ComicPersistence,
			ComicPersistence.of({
				load: Effect.succeed(comics),
				save: () =>
					options.failWrites
						? Effect.fail(new ComicStorageError({ operation: 'write' }))
						: Effect.void,
			}),
		);
		return Layer.mergeAll(
			AssetStore.layerMemory.pipe(Layer.provide(ids)),
			ComicRepository.layer.pipe(Layer.provide(persistence)),
		);
	});
}

const files = Effect.flatMap(AssetStore, (store) => store.list);
const putFile = (blob = new Blob(['x'])) => Effect.flatMap(AssetStore, (store) => store.put(blob));

describe('asset workflows (REQ-025)', () => {
	it.effect('a command that fails after staging leaves no file behind', () =>
		Effect.gen(function* () {
			const layer = yield* setup([comic]);
			const { error, left } = yield* Effect.gen(function* () {
				const error = yield* runAssetWorkflow((stage) =>
					Effect.gen(function* () {
						yield* stage(new Blob(['a']));
						yield* stage(new Blob(['b']));
						yield* renameComic('missing', 'x');
					}),
				).pipe(Effect.flip);
				return { error, left: yield* files };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'ComicNotFoundError');
			assert.deepStrictEqual(left, []);
		}),
	);

	it.effect('a metadata write that fails leaves no file behind', () =>
		Effect.gen(function* () {
			const layer = yield* setup([comic], { failWrites: true });
			const { error, left } = yield* Effect.gen(function* () {
				const error = yield* runAssetWorkflow((stage) =>
					Effect.gen(function* () {
						const src = yield* stage(new Blob(['a']));
						yield* addComic({ ...comic, cover: image(src) });
					}),
				).pipe(Effect.flip);
				return { error, left: yield* files };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'ComicStorageError');
			assert.deepStrictEqual(left, []);
		}),
	);

	it.effect('cancelling after staging leaves no file behind', () =>
		Effect.gen(function* () {
			const layer = yield* setup([comic]);
			const left = yield* Effect.gen(function* () {
				const staged = yield* Ref.make(false);
				const fiber = yield* runAssetWorkflow((stage) =>
					Effect.gen(function* () {
						yield* stage(new Blob(['a']));
						yield* Ref.set(staged, true);
						return yield* Effect.never;
					}),
				).pipe(Effect.forkChild);
				yield* Effect.repeat(Ref.get(staged), { until: (done) => done });
				yield* Fiber.interrupt(fiber);
				return yield* files;
			}).pipe(Effect.provide(layer));
			assert.deepStrictEqual(left, []);
		}),
	);

	it.effect('a replaced image is deleted; images still in use and new ones stay', () =>
		Effect.gen(function* () {
			const layer = yield* setup([]);
			const { kept, cover } = yield* Effect.gen(function* () {
				const oldCover = yield* putFile();
				const panelImage = yield* putFile();
				const [first, ...rest] = comic.panels;
				const withFiles: Comic = {
					...comic,
					cover: image(oldCover),
					panels: first ? [{ ...first, image: image(panelImage) }, ...rest] : rest,
				};
				yield* addComic(withFiles);
				const cover = yield* runAssetWorkflow((stage) =>
					Effect.gen(function* () {
						const src = yield* stage(new Blob(['new']));
						yield* addComic({ ...withFiles, cover: image(src) });
						return src;
					}),
				);
				return { kept: { oldCover, panelImage, files: yield* files }, cover };
			}).pipe(Effect.provide(layer));
			assert.sameMembers([...kept.files], [kept.panelImage, cover]);
			assert.notInclude(kept.files, kept.oldCover);
		}),
	);

	it.effect('a staged file the command did not use is deleted', () =>
		Effect.gen(function* () {
			const layer = yield* setup([comic]);
			const left = yield* Effect.gen(function* () {
				yield* runAssetWorkflow((stage) =>
					Effect.gen(function* () {
						yield* stage(new Blob(['unused']));
						yield* renameComic(comic.id, 'Renamed');
					}),
				);
				return yield* files;
			}).pipe(Effect.provide(layer));
			assert.deepStrictEqual(left, []);
		}),
	);
});
