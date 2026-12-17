import { assert, describe, it } from '@effect/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { detailsOf, focusAfterDelete, titleOf } from './tiles';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;

describe('Library tiles', () => {
	it('moves focus to the next comic, the one before at the end, or none (REQ-225-5)', () => {
		assert.strictEqual(focusAfterDelete(['a', 'b', 'c'], 'a'), 'b');
		assert.strictEqual(focusAfterDelete(['a', 'b', 'c'], 'b'), 'c');
		assert.strictEqual(focusAfterDelete(['a', 'b', 'c'], 'c'), 'b');
		assert.isNull(focusAfterDelete(['a'], 'a'));
		assert.isNull(focusAfterDelete(['a'], 'missing'));
	});

	it('says the style and panel count (REQ-295-1)', () => {
		assert.strictEqual(
			detailsOf({ ...comic, style: 'anime', panels: comic.panels.slice(0, 1) }),
			'Anime · 1 panel',
		);
		assert.strictEqual(
			detailsOf({ ...comic, style: 'noir' }),
			`Noir · ${comic.panels.length} panels`,
		);
	});

	it('names a comic without a title "Untitled comic" (REQ-236-3)', () => {
		assert.strictEqual(titleOf({ ...comic, title: '  ' }), 'Untitled comic');
	});
});
