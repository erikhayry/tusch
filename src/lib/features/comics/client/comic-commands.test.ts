import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Ref } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import {
	ComicRepository,
	addComic,
	changePanel,
	deleteComic,
	deletePanel,
	insertPanel,
	renameComic,
} from './comic-commands';
import { ComicPersistence, ComicStorageError } from './comic-persistence';

const EXAMPLES: ReadonlyArray<Comic> = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics;
const [first, second] = EXAMPLES;
const firstId = first?.id ?? '';
const firstPanelId = first?.panels[0]?.id ?? '';

/** A stored library that counts its reads and writes, and can refuse to write. */
function storage(options: { failWrites?: boolean } = {}) {
	return Effect.gen(function* () {
		const loads = yield* Ref.make(0);
		const writes = yield* Ref.make<ReadonlyArray<ReadonlyArray<Comic>>>([]);
		const persistence = ComicPersistence.of({
			load: Effect.as(
				Ref.update(loads, (n) => n + 1),
				EXAMPLES,
			),
			save: (comics) =>
				options.failWrites
					? Effect.fail(new ComicStorageError({ operation: 'write' }))
					: Ref.update(writes, (saved) => [...saved, comics]),
		});
		const layer = ComicRepository.layer.pipe(
			Layer.provide(Layer.succeed(ComicPersistence, persistence)),
		);
		return { loads, writes, layer };
	});
}

const allComics = Effect.flatMap(ComicRepository, (repository) => repository.all);

describe('domain commands', () => {
	it.effect('loads the stored comics once, however many commands run', () =>
		Effect.gen(function* () {
			const { loads, layer } = yield* storage();
			yield* Effect.gen(function* () {
				yield* allComics;
				yield* renameComic(firstId, 'One');
				yield* renameComic(firstId, 'Two');
			}).pipe(Effect.provide(layer));
			assert.strictEqual(yield* Ref.get(loads), 1);
		}),
	);

	it.effect('a rename writes once and leaves the other comics as they were', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* renameComic(firstId, 'A new title');
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			const saved = yield* Ref.get(writes);
			assert.lengthOf(saved, 1);
			assert.strictEqual(saved[0], comics);
			assert.strictEqual(comics[0]?.title, 'A new title');
			// Copy-on-write: the stored comic is untouched, and the others are the same objects.
			assert.notStrictEqual(first?.title, 'A new title');
			assert.strictEqual(comics[1], second);
		}),
	);

	it.effect('adding a comic writes once; adding it again replaces it', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const made = { ...EXAMPLES[2], id: 'eeeeeeee-0000-4000-8000-000000000001' } as Comic;
			const comics = yield* Effect.gen(function* () {
				yield* addComic(made);
				yield* addComic({ ...made, title: 'Changed' });
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 2);
			assert.lengthOf(comics, EXAMPLES.length + 1);
			assert.strictEqual(comics.at(-1)?.title, 'Changed');
		}),
	);

	it.effect('deleting a comic writes once', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* deleteComic(firstId);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.isFalse(comics.some(({ id }) => id === firstId));
		}),
	);

	it.effect('a panel change writes once and changes only that panel', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* changePanel(firstId, firstPanelId, (panel) =>
					Effect.succeed({ ...panel, captions: ['Changed'] }),
				);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(comics[0]?.panels[0]?.captions, ['Changed']);
			assert.strictEqual(comics[0]?.panels[1], first?.panels[1]);
		}),
	);

	it.effect.each([
		['deleting a missing comic', deleteComic('missing'), 'ComicNotFoundError'],
		['renaming a missing comic', renameComic('missing', 'x'), 'ComicNotFoundError'],
		[
			'changing a missing panel',
			changePanel(firstId, 'missing', (panel) => Effect.succeed(panel)),
			'PanelNotFoundError',
		],
	] as const)('%s fails by tag and writes nothing', ([, command, tag]) =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const error = yield* Effect.flip(command).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, tag);
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);

	it.effect('when the write fails, the comics stay as they were', () =>
		Effect.gen(function* () {
			const { layer } = yield* storage({ failWrites: true });
			const { error, comics } = yield* Effect.gen(function* () {
				const error = yield* Effect.flip(renameComic(firstId, 'Lost'));
				return { error, comics: yield* allComics };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'ComicStorageError');
			assert.strictEqual(comics, EXAMPLES);
		}),
	);

	it.effect('REQ-237-1: a new panel goes at its place in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const panel = { ...(first?.panels[0] as Comic['panels'][number]), id: 'new-panel' };
			const comics = yield* Effect.gen(function* () {
				yield* insertPanel(firstId, panel, 1);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			const ids = comics.find(({ id }) => id === firstId)?.panels.map(({ id }) => id);
			assert.deepStrictEqual(ids, [
				firstPanelId,
				'new-panel',
				...(first?.panels.slice(1).map(({ id }) => id) ?? []),
			]);
			assert.strictEqual((yield* Ref.get(writes)).length, 1);
		}),
	);

	it.effect('a new panel outside the comic is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const panel = { ...(first?.panels[0] as Comic['panels'][number]), id: 'new-panel' };
			const error = yield* insertPanel(firstId, panel, 99).pipe(Effect.flip, Effect.provide(layer));
			assert.strictEqual(error._tag, 'PanelIndexError');
			assert.strictEqual((yield* Ref.get(writes)).length, 0);
		}),
	);

	it.effect('REQ-013: deleting a panel drops it and its crops in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* deletePanel(firstId, firstPanelId);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			const comic = comics.find(({ id }) => id === firstId);
			assert.isFalse(comic?.panels.some(({ id }) => id === firstPanelId));
			assert.isFalse(
				comic?.characters.some(({ images }) =>
					images.some(({ panelId }) => panelId === firstPanelId),
				),
			);
			assert.strictEqual((yield* Ref.get(writes)).length, 1);
		}),
	);
});
