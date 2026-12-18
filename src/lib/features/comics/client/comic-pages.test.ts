import { assert, describe, it } from '@effect/vitest';
import type { ComicPage } from '#lib/types/comic.ts';
import {
	addPageIn,
	deletePageIn,
	insertPanelIn,
	movePanelIn,
	pagesOf,
	removePanelIn,
} from './comic-pages';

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

describe('moving panels between pages', () => {
	const three = [page('one', ['a']), page('one', ['b']), page('one', ['c'])];

	it('REQ-496-1: a comic with no stored pages has one panel per page', () => {
		const panels = ['a', 'b'].map((id) => ({ id }));
		assert.deepStrictEqual(pagesOf({ panels } as never), [page('one', ['a']), page('one', ['b'])]);
	});

	it('REQ-593-2: into an empty slot, the old slot is left empty', () => {
		const pages = [page('two-side-by-side', ['a', null]), page('one', ['b']), page('one', ['c'])];
		assert.deepStrictEqual(movePanelIn(pages, 'c', { page: 0, slot: 1 }), [
			page('two-side-by-side', ['a', 'c']),
			page('one', ['b']),
			page('one', [null]),
		]);
	});

	it('REQ-593-3: into a full slot, the two swap', () => {
		assert.deepStrictEqual(movePanelIn(three, 'a', { page: 2, slot: 0 }), [
			page('one', ['c']),
			page('one', ['b']),
			page('one', ['a']),
		]);
	});

	it('REQ-593-5: into a tray, it leaves its page', () => {
		assert.deepStrictEqual(movePanelIn(three, 'c', { page: 0, slot: null }), [
			page('one', ['a'], ['c']),
			page('one', ['b']),
			page('one', [null]),
		]);
	});

	it('REQ-593-6: out of a tray into an empty slot, and the tray is empty', () => {
		const pages = [page('one', ['a'], ['c']), page('one', ['b']), page('one', [null])];
		assert.deepStrictEqual(movePanelIn(pages, 'c', { page: 2, slot: 0 }), three);
	});

	it('REQ-593-6: out of a tray into a full slot, the panel there takes its place in the tray', () => {
		const pages = [page('one', ['a'], ['c']), page('one', ['b'])];
		assert.deepStrictEqual(movePanelIn(pages, 'c', { page: 1, slot: 0 }), [
			page('one', ['a'], ['b']),
			page('one', ['c']),
		]);
	});

	it('changes nothing for its own place, and refuses a place or panel that is not there', () => {
		assert.strictEqual(movePanelIn(three, 'a', { page: 0, slot: 0 }), three);
		assert.isUndefined(movePanelIn(three, 'a', { page: 3, slot: 0 }));
		assert.isUndefined(movePanelIn(three, 'a', { page: 1, slot: 1 }));
		assert.isUndefined(movePanelIn(three, 'x', { page: 1, slot: 0 }));
	});

	it('REQ-593-7: adds an empty page of one slot at the end', () => {
		assert.deepStrictEqual(addPageIn(three).at(-1), page('one', [null]));
	});

	it('REQ-593-8: deletes only an empty page', () => {
		const pages = [page('one', ['a'], ['c']), page('one', [null])];
		assert.deepStrictEqual(deletePageIn(pages, 1), [page('one', ['a'], ['c'])]);
		assert.isUndefined(deletePageIn(pages, 0));
		assert.isUndefined(deletePageIn(pages, 2));
		assert.isUndefined(deletePageIn([page('one', [null], ['c'])], 0));
	});
});
