import { assert, describe, it } from '@effect/vitest';
import type { ComicPage } from '#lib/types/comic.ts';
import { insertPanelIn, removePanelIn } from './comic-pages';

const page = (layout: ComicPage['layout'], slots: (string | null)[], side: string[] = []) => ({
	layout,
	slots,
	side,
});

describe('stored pages when a panel comes or goes', () => {
	it('REQ-593-9: a new panel takes the next empty slot of its neighbour’s page', () => {
		const pages = [page('two-stacked', ['a', null]), page('one', ['b'])];
		assert.deepStrictEqual(insertPanelIn(pages, 'new', { id: 'a', before: false }), [
			page('two-stacked', ['a', 'new']),
			page('one', ['b']),
		]);
	});

	it('REQ-593-10: after a full page it gets a page of its own; in front, before it', () => {
		const pages = [page('one', ['a']), page('one', ['b'])];
		assert.deepStrictEqual(insertPanelIn(pages, 'new', { id: 'a', before: false }), [
			page('one', ['a']),
			page('one', ['new']),
			page('one', ['b']),
		]);
		assert.deepStrictEqual(insertPanelIn(pages, 'new', { id: 'a', before: true }), [
			page('one', ['new']),
			page('one', ['a']),
			page('one', ['b']),
		]);
	});

	it('with no neighbour it takes the first empty slot, else a page at the end', () => {
		assert.deepStrictEqual(insertPanelIn([page('two-stacked', [null, null])], 'new', undefined), [
			page('two-stacked', ['new', null]),
		]);
		assert.deepStrictEqual(insertPanelIn([], 'new', undefined), [page('one', ['new'])]);
	});

	it('REQ-496-4: a deleted panel leaves its slot empty and leaves the side', () => {
		const pages = [page('two-stacked', ['a', 'b'], ['c'])];
		assert.deepStrictEqual(removePanelIn(pages, 'a'), [page('two-stacked', [null, 'b'], ['c'])]);
		assert.deepStrictEqual(removePanelIn(pages, 'c'), [page('two-stacked', ['a', 'b'])]);
	});
});
