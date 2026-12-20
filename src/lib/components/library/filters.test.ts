import { assert, describe, it } from '@effect/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { activeFilterOf, ALL_COMICS, filtersOf, shelfUnder } from './filters';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = (id: string, extra: Partial<Comic> = {}): Comic => ({
	...(example as Comic),
	id,
	title: `Comic ${id}`,
	...extra,
});

const first = comic('a');
const episode = comic('b', { groupId: 'a' });
const strip = comic('c', { layout: 'strip' });
const library = [first, episode, strip];

describe('Library filters (#788)', () => {
	it('offers all comics, quick strips and each series, with counts', () => {
		assert.deepStrictEqual(filtersOf(library), [
			{ value: ALL_COMICS, label: m.allComics(), count: 3 },
			{ value: 'strips', label: m.quickStrips(), count: 1 },
			{ value: 'series:a', label: m.seriesFilter({ title: 'Comic a' }), count: 2 },
		]);
	});

	it('offers no quick strips or series while there are none', () => {
		assert.deepStrictEqual(
			filtersOf([first]).map(({ value }) => value),
			[ALL_COMICS],
		);
	});

	it('goes back to all comics when the chosen filter has nothing left', () => {
		assert.strictEqual(activeFilterOf(library, 'strips'), 'strips');
		assert.strictEqual(activeFilterOf([first, episode], 'strips'), ALL_COMICS);
		assert.strictEqual(activeFilterOf(library, 'elsewhere'), ALL_COMICS);
	});

	it('shows only quick strips, or one series as single tiles in order', () => {
		assert.deepStrictEqual(shelfUnder(library, 'strips'), [{ _tag: 'Single', comic: strip }]);
		assert.deepStrictEqual(shelfUnder(library, 'series:a'), [
			{ _tag: 'Single', comic: first },
			{ _tag: 'Single', comic: episode },
		]);
	});

	it('stacks series under all comics, as before (REQ-533-1)', () => {
		assert.deepStrictEqual(
			shelfUnder(library, ALL_COMICS).map(({ _tag }) => _tag),
			['Series', 'Single'],
		);
	});
});
