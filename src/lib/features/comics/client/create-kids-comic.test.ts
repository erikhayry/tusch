import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Ref, Schema } from 'effect';
import { Ids } from '#lib/client/ids.ts';
import { type Comic, ComicSchema } from '#lib/types/comic.ts';
import { ComicRepository } from './comic-repository';
import { ComicPersistence, ComicStorageError } from './comic-persistence';
import { createKidsComic } from './create-kids-comic';

const uuid = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;

const setup = (options: { readonly failWrites?: boolean } = {}) =>
	Effect.gen(function* () {
		const writes = yield* Ref.make<ReadonlyArray<ReadonlyArray<Comic>>>([]);
		const persistence = ComicPersistence.of({
			load: Effect.succeed([]),
			save: (comics) =>
				options.failWrites
					? Effect.fail(new ComicStorageError({ operation: 'write' }))
					: Ref.update(writes, (saved) => [...saved, comics]),
		});
		let n = 0;
		const layer = Layer.mergeAll(
			ComicRepository.layer.pipe(Layer.provide(Layer.succeed(ComicPersistence, persistence))),
			Layer.succeed(Ids, Ids.of({ next: Effect.sync(() => uuid(++n)) })),
		);
		return { writes, layer };
	});

const INPUT = {
	title: 'The Brave Cat',
	style: 'crayon' as const,
	characters: [
		{ name: 'Mira', look: 'Curly red hair and a yellow raincoat' },
		{ name: 'Cat', look: 'A small black cat with a white tail' },
	] as const,
};

describe('createKidsComic', () => {
	it.effect(
		'REQ-754-2: keeps a portrait kids comic with its characters and one empty panel, in one write',
		() =>
			Effect.gen(function* () {
				const { writes, layer } = yield* setup();
				const ids = yield* createKidsComic(INPUT).pipe(Effect.provide(layer));
				assert.deepStrictEqual(ids, { comicId: uuid(1), panelId: uuid(2) });
				const saved = yield* Ref.get(writes);
				assert.strictEqual(saved.length, 1);
				const comic = saved[0]?.[0];
				assert.deepStrictEqual(comic, {
					id: uuid(1),
					title: 'The Brave Cat',
					style: 'crayon',
					imageFormat: 'portrait',
					written: true,
					kids: true,
					panels: [
						{ id: uuid(2), editorialTitle: '', visualDescription: '', captions: [], dialogue: [] },
					],
					characters: [
						{ id: uuid(3), name: 'Mira', look: 'Curly red hair and a yellow raincoat', images: [] },
						{ id: uuid(4), name: 'Cat', look: 'A small black cat with a white tail', images: [] },
					],
					// The test clock's time: a new comic is marked as changed now (#969).
					editedAt: 0,
				});
				// What it stores decodes as a comic, so the next load reads it.
				assert.isTrue(Schema.is(ComicSchema)(comic));
			}),
	);

	it.effect('fails when this browser refuses the write', () =>
		Effect.gen(function* () {
			const { layer } = yield* setup({ failWrites: true });
			const result = yield* createKidsComic(INPUT).pipe(Effect.provide(layer), Effect.flip);
			assert.strictEqual(result._tag, 'ComicStorageError');
		}),
	);
});
