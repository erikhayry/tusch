import { assert, describe, it } from '@effect/vitest';
import { DateTime, Effect, Layer, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';
import { AssetStorageError, AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import type { Comic } from '#lib/types/comic.ts';
import { backupFile } from './back-up-library';
import { EXAMPLES, allComics, storage } from './stored-library.fixture';
import { restoreBackup } from './workflows/restore-backup';

const [one, two] = EXAMPLES.slice(0, 2).map((comic, index) => ({
	...comic,
	editedAt: 1000 + index,
})) as [Comic, Comic];

const PICTURE = 'data:image/webp;base64,AAAA';
const backup = (comics: ReadonlyArray<Comic>) =>
	backupFile(comics, () => Effect.succeed(Option.some(PICTURE)));

/** Restores each file in turn into a library holding `comics`, with room for `space` images. */
const restore = (
	files: ReadonlyArray<Blob>,
	{ comics = [], space = Infinity }: { comics?: ReadonlyArray<Comic>; space?: number } = {},
) =>
	Effect.gen(function* () {
		const { layer } = yield* storage({ comics });
		const counter = yield* Ref.make(0);
		const ids = Layer.succeed(
			Ids,
			Ids.of({ next: Ref.modify(counter, (n) => [`new-${n}`, n + 1]) }),
		);
		const assets = Layer.effect(
			AssetStore,
			Effect.gen(function* () {
				const store = yield* AssetStore;
				const left = yield* Ref.make(space);
				return AssetStore.of({
					...store,
					put: (blob) =>
						Effect.flatMap(
							Ref.modify(left, (n) => [n, n - 1]),
							(n) =>
								n > 0
									? store.put(blob)
									: Effect.fail(new AssetStorageError({ operation: 'write' })),
						),
				});
			}),
		).pipe(Layer.provide(AssetStore.layerMemory));
		return yield* Effect.gen(function* () {
			const results = yield* Effect.forEach(files, restoreBackup);
			return { results, comics: yield* allComics, stored: yield* (yield* AssetStore).list };
		}).pipe(Effect.provide(Layer.mergeAll(layer, assets).pipe(Layer.provideMerge(ids))));
	});

/** The images a comic names, each stored on its own. */
const imagesIn = (comic: Comic) => (JSON.stringify(comic).match(/"src":/g) ?? []).length;

describe('a backup of the library (#290)', () => {
	it.effect('REQ-290-1: is one JSON file named with the day, holding every comic', () =>
		Effect.gen(function* () {
			// Midday, so it is the same day in nearly every time zone.
			const midday = DateTime.makeUnsafe('2026-12-04T12:00:00Z');
			yield* TestClock.setTime(DateTime.toEpochMillis(midday));
			const file = yield* backup([one, two]);
			assert.strictEqual(file.name, 'Tusch backup 2026-12-04.json');
			const json = JSON.parse(yield* Effect.promise(() => file.text()));
			assert.strictEqual(json.count, 2);
			assert.deepStrictEqual(
				json.comics.map(({ comic }: { comic: Comic }) => comic.id),
				[one.id, two.id],
			);
		}),
	);

	it.effect('REQ-290-2: comes back with its ids, its times and its images', () =>
		Effect.gen(function* () {
			const { results, comics, stored } = yield* restore([yield* backup([one, two])]);
			assert.deepStrictEqual(results, [{ added: 2, had: 0, damaged: 0, full: false }]);
			assert.deepStrictEqual(
				comics.map(({ id, title, groupId, editedAt }) => ({ id, title, groupId, editedAt })),
				[one, two].map(({ id, title, groupId, editedAt }) => ({ id, title, groupId, editedAt })),
			);
			assert.strictEqual(stored.length, imagesIn(one) + imagesIn(two));
		}),
	);

	it.effect('REQ-290-3: adds nothing the second time', () =>
		Effect.gen(function* () {
			const file = yield* backup([one, two]);
			const { results, comics } = yield* restore([file, file]);
			assert.deepStrictEqual(results[1], { added: 0, had: 2, damaged: 0, full: false });
			assert.lengthOf(comics, 2);
		}),
	);

	it.effect('REQ-290-4: a later version is a copy, and an earlier one is left out', () =>
		Effect.gen(function* () {
			const later = { ...one, title: 'Later', editedAt: 5000 };
			const { results, comics } = yield* restore([yield* backup([later])], { comics: [one, two] });
			assert.deepStrictEqual(results[0], { added: 1, had: 0, damaged: 0, full: false });
			assert.deepStrictEqual(
				comics.map(({ title }) => title),
				[one.title, two.title, 'Later'],
			);
			assert.notStrictEqual(comics[2]?.id, one.id);
			const again = yield* restore([yield* backup([one])], { comics: [later] });
			assert.deepStrictEqual(again.results[0], { added: 0, had: 1, damaged: 0, full: false });
		}),
	);

	it.effect('REQ-290-5: keeps what was added before the space ran out', () =>
		Effect.gen(function* () {
			const { results, comics, stored } = yield* restore([yield* backup([two, one])], {
				space: imagesIn(two),
			});
			assert.deepStrictEqual(results, [{ added: 1, had: 0, damaged: 0, full: true }]);
			assert.lengthOf(comics, 1);
			assert.strictEqual(stored.length, imagesIn(two));
		}),
	);

	it.effect('counts the comics a damaged or cut file lost', () =>
		Effect.gen(function* () {
			const whole = yield* Effect.flatMap(backup([one, two]), (file) =>
				Effect.promise(() => file.text()),
			);
			const [head = '', first = ''] = whole.split('\n');
			const { results } = yield* restore([
				new Blob([whole.slice(0, -100)]),
				new Blob([`${head}\n${first}\n`]),
			]);
			assert.deepStrictEqual(results, [
				{ added: 1, had: 0, damaged: 1, full: false },
				{ added: 0, had: 1, damaged: 1, full: false },
			]);
		}),
	);

	it.effect('refuses a backup from a newer version', () =>
		Effect.gen(function* () {
			const newer = new Blob(['{"format":"tusch-library","version":2,"count":0,"comics":[\n]}']);
			const error = yield* Effect.flip(restore([newer]));
			assert.deepInclude(error, { reason: 'newerVersion' });
		}),
	);
});
