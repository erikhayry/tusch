import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
	ComicPersistence,
	INVALID_COMICS_KEY,
	decodeComicSnapshot,
	encodeComicSnapshot,
} from './comic-persistence';

const FIXTURES = path.resolve(import.meta.dirname, '../../../../tests/fixtures');
const fixture = (name: string) => readFileSync(path.join(FIXTURES, name), 'utf8');

/** Each snapshot v1 could leave in `comics_db`, and whether v2 writes it again. */
const SNAPSHOTS = [
	{ name: 'comics-db-v2', upgraded: false },
	{ name: 'comics-db-v2-examples', upgraded: false },
	{ name: 'comics-db-v1', upgraded: true },
	{ name: 'comics-db-unversioned', upgraded: true },
] as const;

const json = (value: unknown) => JSON.parse(JSON.stringify(value));

/** The snapshot with the last page of its first comic left without slots. */
function withoutLastPageSlots(raw: string): string {
	const snapshot = JSON.parse(raw);
	snapshot.comics[0].pages.at(-1).slots = [];
	return JSON.stringify(snapshot);
}

describe('v1 snapshots (REQ-026)', () => {
	it.effect.each(SNAPSHOTS)('reads $name as v1 read it', ({ name, upgraded }) =>
		Effect.gen(function* () {
			const read = yield* decodeComicSnapshot(fixture(`${name}.json`));
			assert.deepStrictEqual(json(read.comics), JSON.parse(fixture(`${name}.v1-read.json`)));
			assert.strictEqual(read.upgraded, upgraded);
		}),
	);

	it.effect.each(SNAPSHOTS)('writes $name back as the same comics', ({ name }) =>
		Effect.gen(function* () {
			const read = yield* decodeComicSnapshot(fixture(`${name}.json`));
			const again = yield* decodeComicSnapshot(yield* encodeComicSnapshot(read.comics));
			assert.deepStrictEqual(again.comics, read.comics);
			assert.isFalse(again.upgraded);
		}),
	);

	it.effect.each(['comics-db-v2', 'comics-db-v2-examples'])(
		'encodes %s to exactly what was stored',
		(name) =>
			Effect.gen(function* () {
				const raw = fixture(`${name}.json`);
				const read = yield* decodeComicSnapshot(raw);
				assert.deepStrictEqual(
					JSON.parse(yield* encodeComicSnapshot(read.comics)),
					JSON.parse(raw),
				);
			}),
	);

	it.effect('keeps the time of a comic\u2019s last change through a write and a read (#969)', () =>
		Effect.gen(function* () {
			const read = yield* decodeComicSnapshot(fixture('comics-db-v2.json'));
			const marked = read.comics.map((comic, index) =>
				index === 0 ? { ...comic, editedAt: 1_700_000_000_000 } : comic,
			);
			const again = yield* decodeComicSnapshot(yield* encodeComicSnapshot(marked));
			assert.deepStrictEqual(again.comics, marked);
		}),
	);

	it.effect('fills version 1 pages in the order v1 did', () =>
		Effect.gen(function* () {
			const { comics } = yield* decodeComicSnapshot(fixture('comics-db-v1.json'));
			const pages = comics[0]?.pages?.map(({ layout, slots }) => [layout, slots.length]);
			assert.deepStrictEqual(pages, [
				['two-stacked', 2],
				['four-grid', 4],
			]);
		}),
	);

	it.effect('reads one file stored as both variants as portrait only (REQ-103-2)', () =>
		Effect.gen(function* () {
			const { comics } = yield* decodeComicSnapshot(fixture('comics-db-unversioned.json'));
			const image = comics[0]?.panels[0]?.image;
			assert.isDefined(image?.portrait);
			assert.isUndefined(image?.landscape);
		}),
	);

	it.effect.each([
		['corrupt JSON', '{"version": 2, "comics": ['],
		['an unknown version', '{"version": 3, "comics": []}'],
		['a comic without a title', '{"version": 2, "comics": [{"id": "x"}]}'],
		['a page with too few slots', withoutLastPageSlots(fixture('comics-db-v2.json'))],
	])('fails on %s with a typed error', ([, raw]) =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(decodeComicSnapshot(raw));
			assert.strictEqual(error._tag, 'ComicSnapshotDecodeError');
		}),
	);
});

describe('ComicPersistence', () => {
	const run = <A, E>(stored: Record<string, string>, body: Effect.Effect<A, E, ComicPersistence>) =>
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			for (const [key, value] of Object.entries(stored)) {
				yield* store.set(key, value);
			}
			const result = yield* body.pipe(Effect.provide(ComicPersistence.layer));
			return { result, store };
		}).pipe(Effect.provide(KeyValueStore.layerMemory));

	it.effect('starts empty and writes nothing when nothing is stored', () =>
		Effect.gen(function* () {
			const { result, store } = yield* run(
				{},
				Effect.flatMap(ComicPersistence, (p) => p.load),
			);
			assert.deepStrictEqual(result, []);
			assert.strictEqual(yield* store.size, 0);
		}),
	);

	it.effect('writes an older snapshot again as version 2', () =>
		Effect.gen(function* () {
			const { result, store } = yield* run(
				{ comics_db: fixture('comics-db-unversioned.json') },
				Effect.flatMap(ComicPersistence, (p) => p.load),
			);
			// Its second comic is v1's unchanged example, which goes as v1's own load dropped it.
			assert.deepStrictEqual(
				result.map(({ id }) => id),
				['dddddddd-0000-4000-8000-000000000004'],
			);
			const saved = JSON.parse((yield* store.get('comics_db')) ?? '{}');
			assert.strictEqual(saved.version, 2);
			assert.deepStrictEqual(saved.comics, json(result));
		}),
	);

	it.effect('drops v1\u2019s unchanged examples and saves once (REQ-326-2)', () =>
		Effect.gen(function* () {
			const { result, store } = yield* run(
				{ comics_db: fixture('comics-db-v2-examples.json') },
				Effect.flatMap(ComicPersistence, (p) => p.load),
			);
			assert.deepStrictEqual(result, []);
			assert.deepStrictEqual(JSON.parse((yield* store.get('comics_db')) ?? ''), {
				version: 2,
				comics: [],
			});
		}),
	);

	it.effect('keeps an example the visitor changed (REQ-326-3)', () =>
		Effect.gen(function* () {
			const snapshot = JSON.parse(fixture('comics-db-v2-examples.json'));
			snapshot.comics[1].title = 'Moon landing';
			const { result } = yield* run(
				{ comics_db: JSON.stringify(snapshot) },
				Effect.flatMap(ComicPersistence, (p) => p.load),
			);
			assert.deepStrictEqual(
				result.map(({ title }) => title),
				['Moon landing'],
			);
		}),
	);

	it.effect('keeps a corrupt snapshot aside and starts empty (REQ-026)', () =>
		Effect.gen(function* () {
			const corrupt = '{"version": 2, "comics": [';
			const { result, store } = yield* run(
				{ comics_db: corrupt },
				Effect.flatMap(ComicPersistence, (p) => p.load),
			);
			assert.deepStrictEqual(result, []);
			assert.strictEqual(yield* store.get(INVALID_COMICS_KEY), corrupt);
			assert.deepStrictEqual(JSON.parse((yield* store.get('comics_db')) ?? ''), {
				version: 2,
				comics: [],
			});
		}),
	);

	it.effect('fails with a typed error when storage cannot be read', () =>
		Effect.gen(function* () {
			const broken = Layer.succeed(
				KeyValueStore.KeyValueStore,
				KeyValueStore.makeStringOnly({
					get: () =>
						Effect.fail(
							new KeyValueStore.KeyValueStoreError({ method: 'get', message: 'blocked' }),
						),
					set: () => Effect.void,
					remove: () => Effect.void,
					clear: Effect.void,
					size: Effect.succeed(0),
					keys: Effect.succeed([]),
				}),
			);
			const error = yield* Effect.flatMap(ComicPersistence, (p) => p.load).pipe(
				Effect.flip,
				Effect.provide(ComicPersistence.layer.pipe(Layer.provide(broken))),
			);
			assert.strictEqual(error._tag, 'ComicStorageError');
			assert.strictEqual(error.operation, 'read');
		}),
	);
});
