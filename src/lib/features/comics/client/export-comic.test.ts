import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { comicData } from './export-comic';

const comics = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2.json'),
		'utf8',
	),
).comics as Comic[];
/** The comic with every field v1 could save: both variants, replaced images, crops with undo. */
const [complete] = comics as [Comic];

/** Each file as a data URL naming it, except the lost ones. */
const reading =
	(lost: ReadonlyArray<string> = []) =>
	(src: string) =>
		Effect.succeed(
			lost.includes(src) ? Option.none() : Option.some(`data:image/webp;base64,${src}`),
		);

const sources = (value: unknown) => JSON.stringify(value).match(/"src":"[^"]*"/g) ?? [];

describe('exporting a comic (REQ-90)', () => {
	it.effect('REQ-90-2: a versioned envelope with every image embedded as a data URL', () =>
		Effect.gen(function* () {
			const data = yield* comicData(complete, reading());
			assert.strictEqual(data.format, 'tusch-comic');
			assert.strictEqual(data.version, 1);
			assert.strictEqual(sources(data.comic).length, sources(complete).length);
			assert.isTrue(sources(data.comic).every((pair) => pair.includes('"src":"data:image/webp')));
			assert.deepStrictEqual(
				{ ...data.comic, cover: undefined, previousCover: undefined, panels: [], characters: [] },
				{ ...complete, cover: undefined, previousCover: undefined, panels: [], characters: [] },
			);
		}),
	);

	it.effect('REQ-90-3: a lost cover is left out, and the panels keep their images', () =>
		Effect.gen(function* () {
			const cover = [complete.cover?.portrait?.src, complete.cover?.landscape?.src].filter(
				(src) => src !== undefined,
			);
			const data = yield* comicData(complete, reading(cover));
			assert.isUndefined(data.comic.cover);
			assert.isDefined(data.comic.panels[0]?.image);
		}),
	);

	it.effect(
		'REQ-90-3: a character crop whose head is lost goes, and its panel keeps its image',
		() =>
			Effect.gen(function* () {
				const [character] = complete.characters;
				const crop = character?.images[0];
				assert.isDefined(crop);
				const data = yield* comicData(complete, reading([crop?.head.src ?? '']));
				assert.strictEqual(
					data.comic.characters[0]?.images.length,
					(character?.images.length ?? 0) - 1,
				);
				assert.isDefined(data.comic.panels.find(({ id }) => id === crop?.panelId)?.image);
			}),
	);

	it.effect('REQ-90-3: one lost variant keeps the other', () =>
		Effect.gen(function* () {
			const portrait = complete.cover?.portrait?.src ?? '';
			const data = yield* comicData(complete, reading([portrait]));
			assert.isUndefined(data.comic.cover?.portrait);
			assert.isDefined(data.comic.cover?.landscape);
		}),
	);
});
