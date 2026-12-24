import { assert, describe, it } from '@effect/vitest';
import { Effect, Exit, Layer, Ref } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import type { Comic } from '#lib/types/comic.ts';
import { ComicRepository } from '../comic-repository';
import { ComicPersistence, ComicStorageError } from '../comic-persistence';
import { importComic } from './import-comic';

const FIXTURES = path.resolve(import.meta.dirname, '../../../../../tests/fixtures');
/** A comic file as v1 exported it: every field v1 could save, each image a data URL. */
const V1_FILE = readFileSync(path.join(FIXTURES, 'comic-file-v1.json'), 'utf8');
const v1File = () => JSON.parse(V1_FILE);

/** A library holding `existing`, whose writes are kept in `saved`, or fail. */
function setup(options: { existing?: ReadonlyArray<Comic>; failWrites?: boolean } = {}) {
	return Effect.gen(function* () {
		const saved = yield* Ref.make<ReadonlyArray<Comic>>(options.existing ?? []);
		const persistence = Layer.succeed(
			ComicPersistence,
			ComicPersistence.of({
				load: Effect.succeed(options.existing ?? []),
				save: (comics) =>
					options.failWrites
						? Effect.fail(new ComicStorageError({ operation: 'write' }))
						: Ref.set(saved, comics),
			}),
		);
		const counter = yield* Ref.make(0);
		const ids = Layer.succeed(
			Ids,
			Ids.of({ next: Ref.modify(counter, (n) => [`new-${n}`, n + 1]) }),
		);
		const layer = Layer.mergeAll(
			AssetStore.layerMemory,
			ComicRepository.layer.pipe(Layer.provide(persistence)),
		).pipe(Layer.provideMerge(ids));
		return { saved, layer };
	});
}

const files = Effect.flatMap(AssetStore, (store) => store.list);

/** Every image file the comic names. */
const sourcesOf = (comic: unknown): string[] =>
	JSON.stringify(comic)
		.match(/"src":"[^"]*"/g)
		?.map((pair) => pair.slice(7, -1)) ?? [];

/** Imports `text` into the library `setup` made; the result, the writes and the stored files. */
const run = (text: string, options: Parameters<typeof setup>[0] = {}) =>
	Effect.gen(function* () {
		const { saved, layer } = yield* setup(options);
		return yield* Effect.gen(function* () {
			const exit = yield* Effect.exit(importComic(text));
			return { exit, saved: yield* Ref.get(saved), stored: yield* files };
		}).pipe(Effect.provide(layer));
	});

const reasonOf = (exit: Exit.Exit<unknown, { readonly reason: string }>) =>
	Exit.isFailure(exit) && exit.cause.reasons[0]?._tag === 'Fail'
		? exit.cause.reasons[0].error.reason
		: null;

describe('importing a comic file (REQ-493)', () => {
	it.effect(
		'REQ-493-1: a file v1 exported becomes a comic of its own, with its images stored',
		() =>
			Effect.gen(function* () {
				const { exit, saved, stored } = yield* run(V1_FILE);
				const [comic] = saved;
				const original = v1File().comic;
				assert.isTrue(Exit.isSuccess(exit));
				assert.strictEqual(comic?.title, original.title);
				assert.notStrictEqual(comic?.id, original.id);
				assert.deepStrictEqual(Exit.isSuccess(exit) && exit.value, {
					comicId: comic?.id ?? '',
					copy: false,
				});
				// Each image is a file of its own in OPFS, named in the comic.
				const sources = sourcesOf(comic);
				assert.strictEqual(sources.length, sourcesOf(original).length);
				assert.deepStrictEqual([...new Set(sources)].sort(), [...stored].sort());
				// An imported comic stands alone: no series (REQ-533).
				assert.isUndefined(comic?.groupId);
			}),
	);

	it.effect('REQ-493-2: its panels get new ids, and its pages and crops follow them', () =>
		Effect.gen(function* () {
			const { saved } = yield* run(V1_FILE);
			const [comic] = saved;
			const original = v1File().comic;
			const ids = new Set(comic?.panels.map(({ id }) => id));
			assert.strictEqual(ids.size, original.panels.length);
			for (const panel of original.panels) {
				assert.isFalse(ids.has(panel.id));
			}
			const named = [
				...(comic?.pages ?? []).flatMap((page) => [...page.slots, ...page.side]),
				...(comic?.characters ?? []).flatMap((character) =>
					character.images.map(({ panelId }) => panelId),
				),
			].filter((id) => id !== null);
			assert.isTrue(named.length > 0);
			assert.isTrue(named.every((id) => ids.has(id)));
		}),
	);

	it.effect('REQ-493-2: a comic the library has is added beside it, as a copy', () =>
		Effect.gen(function* () {
			const existing = { ...v1File().comic, cover: undefined, previousCover: undefined };
			const original: Comic = JSON.parse(
				JSON.stringify(existing, (key, value) => (value === null ? undefined : value)),
			);
			const { exit, saved } = yield* run(V1_FILE, {
				existing: [{ ...original, characters: [], panels: [], pages: [] }],
			});
			assert.strictEqual(saved.length, 2);
			assert.isTrue(Exit.isSuccess(exit) && exit.value.copy);
		}),
	);

	it.effect('REQ-593: a file whose pages only name their layout fills them as v1 did', () =>
		Effect.gen(function* () {
			const file = v1File();
			file.comic.pages = [{ layout: 'two-stacked' }, { layout: 'one' }];
			const { saved } = yield* run(JSON.stringify(file));
			const [comic] = saved;
			const ids = comic?.panels.map(({ id }) => id) ?? [];
			assert.deepStrictEqual(
				comic?.pages?.map(({ slots }) => slots),
				[ids.slice(0, 2), ids.slice(2, 3)],
			);
		}),
	);

	const REFUSED = [
		{ name: 'text that is not JSON', text: 'Remember to buy milk.', reason: 'notComicFile' },
		{ name: 'JSON of another kind', text: '{"comics":[]}', reason: 'notComicFile' },
		{
			name: 'a newer version',
			text: JSON.stringify({ ...v1File(), version: 2 }),
			reason: 'newerVersion',
		},
		{
			name: 'damaged comic data',
			text: JSON.stringify({ ...v1File(), comic: { ...v1File().comic, panels: 'not panels' } }),
			reason: 'damaged',
		},
		{
			name: 'an image that is not a data URL',
			text: V1_FILE.replace(/"src": "data:[^"]*"/, '"src": "https://example.com/a.webp"'),
			reason: 'damaged',
		},
		{
			name: 'an image whose data is not base64',
			text: V1_FILE.replace(/"src": "data:[^"]*"/, '"src": "data:image/webp;base64,%%%"'),
			reason: 'damaged',
		},
	] as const;

	it.effect.each(REFUSED)(
		'REQ-493-3..5: $name is refused, and nothing is kept',
		({ text, reason }) =>
			Effect.gen(function* () {
				const { exit, saved, stored } = yield* run(text);
				assert.strictEqual(reasonOf(exit), reason);
				assert.deepStrictEqual(saved, []);
				assert.deepStrictEqual(stored, []);
			}),
	);

	it.effect('REQ-493-6: when the comic cannot be written, its stored images are deleted', () =>
		Effect.gen(function* () {
			const { exit, saved, stored } = yield* run(V1_FILE, { failWrites: true });
			assert.strictEqual(reasonOf(exit), 'noStorage');
			assert.deepStrictEqual(saved, []);
			assert.deepStrictEqual(stored, []);
		}),
	);
});
