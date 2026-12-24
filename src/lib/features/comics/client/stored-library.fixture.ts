// A stored library for the domain commands' tests, which counts its reads and writes.
import { Effect, Layer, Ref } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { ComicRepository } from './comic-repository';
import { ComicPersistence, ComicStorageError } from './comic-persistence';

export const EXAMPLES: ReadonlyArray<Comic> = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics;
export const [first, second] = EXAMPLES;
export const firstId = first?.id ?? '';
export const firstPanelId = first?.panels[0]?.id ?? '';

/** A stored library that counts its reads and writes, and can refuse to write. */
export function storage(options: { failWrites?: boolean; comics?: ReadonlyArray<Comic> } = {}) {
	return Effect.gen(function* () {
		const loads = yield* Ref.make(0);
		const writes = yield* Ref.make<ReadonlyArray<ReadonlyArray<Comic>>>([]);
		const persistence = ComicPersistence.of({
			load: Effect.as(
				Ref.update(loads, (n) => n + 1),
				options.comics ?? EXAMPLES,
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

export const allComics = Effect.flatMap(ComicRepository, (repository) => repository.all);
