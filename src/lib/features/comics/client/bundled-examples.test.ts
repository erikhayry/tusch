import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isUnchangedExample } from './bundled-examples';
import { decodeComicSnapshot } from './comic-persistence';

const examples = readFileSync(
	path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
	'utf8',
);

describe('v1 example comics (REQ-326-2, REQ-326-3)', () => {
	it.effect('knows each example as v2 decodes it from v1', () =>
		Effect.gen(function* () {
			const { comics } = yield* decodeComicSnapshot(examples);
			assert.strictEqual(comics.length, 3);
			for (const comic of comics) {
				assert.isTrue(isUnchangedExample(comic), comic.title);
			}
		}),
	);

	it.effect('keeps an example that was changed', () =>
		Effect.gen(function* () {
			const { comics } = yield* decodeComicSnapshot(examples);
			for (const comic of comics) {
				assert.isFalse(isUnchangedExample({ ...comic, title: 'Moon landing' }));
			}
		}),
	);
});
