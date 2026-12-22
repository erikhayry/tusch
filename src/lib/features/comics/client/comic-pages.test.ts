import { assert, describe, it } from '@effect/vitest';
import type { Comic, ComicPage } from '#lib/types/comic.ts';
import {
	layoutPage,
	layoutPageIn,
	addPageIn,
	deletePageIn,
	fillSlotIn,
	indexAt,
	insertPanelIn,
	isInComic,
	movePanelIn,
	movePanelInOrder,
	pagesOf,
	putBackIn,
	removePanelIn,
	withPages,
} from './comic-pages';

const page = (layout: ComicPage['layout'], slots: (string | null)[], side: string[] = []) => ({
	layout,
	slots,
	side,
});

describe("page mode's Add panel here (REQ-720-4)", () => {
	const comic = (pages: ComicPage[], ids: string[]) =>
		({ panels: ids.map((id) => ({ id })), pages }) as unknown as Comic;

	it('REQ-720-4: a new panel fills the empty slot it was added in', () => {
		const pages = [page('two-side-by-side', ['a', null]), page('one', ['b'])];
		assert.deepStrictEqual(fillSlotIn(pages, 'new', { page: 0, slot: 1 }), [
			page('two-side-by-side', ['a', 'new']),
			page('one', ['b']),
		]);
	});

	it('a full slot, a tray or a missing page is left to the usual placing', () => {
		const pages = [page('two-side-by-side', ['a', null])];
		assert.strictEqual(fillSlotIn(pages, 'new', { page: 0, slot: 0 }), undefined);
		assert.strictEqual(fillSlotIn(pages, 'new', { page: 0, slot: null }), undefined);
		assert.strictEqual(fillSlotIn(pages, 'new', { page: 3, slot: 0 }), undefined);
	});

	it('its number follows the panels the pages show before the slot', () => {
		const pages = [page('two-side-by-side', ['a', null]), page('two-stacked', [null, 'b'])];
		assert.strictEqual(indexAt(comic(pages, ['a', 'b']), { page: 0, slot: 1 }), 1);
		assert.strictEqual(indexAt(comic(pages, ['a', 'b']), { page: 1, slot: 0 }), 1);
		assert.strictEqual(
			indexAt(comic([page('one', [null]), ...pages], ['a', 'b']), { page: 0, slot: 0 }),
			0,
		);
	});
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

	it('#798: a page that shows no panel goes; the panels out of the comic in it stay out', () => {
		const pages = [page('one', ['a']), page('one', [null], ['c']), page('one', ['b'])];
		assert.deepStrictEqual(deletePageIn(pages, 1), [page('one', ['a'], ['c']), page('one', ['b'])]);
		// The first page's go to the page after it.
		assert.deepStrictEqual(deletePageIn([page('one', [null], ['c']), page('one', ['a'])], 0), [
			page('one', ['a'], ['c']),
		]);
	});
});

describe('changing a page layout', () => {
	it('REQ-496-2: more slots keep the panels and leave the new slots empty', () => {
		assert.deepStrictEqual(
			layoutPage(page('one', ['a']), 'two-side-by-side'),
			page('two-side-by-side', ['a', null]),
		);
	});

	it('REQ-593-1: fewer slots send the panels that no longer fit to the tray, first', () => {
		assert.deepStrictEqual(
			layoutPage(page('two-side-by-side', ['a', 'b'], ['c']), 'one'),
			page('one', ['a'], ['b', 'c']),
		);
	});

	it('REQ-594-3: changes only the page named, and refuses one that is not there', () => {
		const pages = [page('one', ['a']), page('one', ['b'])];
		assert.deepStrictEqual(layoutPageIn(pages, 1, 'two-stacked'), [
			page('one', ['a']),
			page('two-stacked', ['b', null]),
		]);
		assert.isUndefined(layoutPageIn(pages, 2, 'one'));
	});
});

describe('panels kept out of the comic (#798)', () => {
	const comic = (pages: ComicPage[]) =>
		({
			panels: ['a', 'b', 'c', 'd'].map((id) => ({ id })),
			pages,
		}) as unknown as Comic;

	it('come after every panel in the comic, so those close the gap (Decision 2)', () => {
		const shown = withPages(comic([page('one', ['a'], ['b']), page('one', ['c'], ['d'])]), [
			page('one', ['a'], ['b']),
			page('one', ['c'], ['d']),
		]);
		assert.deepStrictEqual(
			shown.panels.map(({ id }) => id),
			['a', 'c', 'b', 'd'],
		);
		assert.isTrue(isInComic(shown, 'c'));
		assert.isFalse(isInComic(shown, 'b'));
	});

	it('every panel is in a comic with no stored pages', () => {
		assert.isTrue(isInComic({ panels: [] } as unknown as Comic, 'a'));
	});

	it('put back, one fills its own page’s first empty slot', () => {
		const pages = [page('two-side-by-side', ['a', null], ['b']), page('one', ['c'])];
		assert.deepStrictEqual(putBackIn(pages, 'b'), [
			page('two-side-by-side', ['a', 'b']),
			page('one', ['c']),
		]);
	});

	it('put back on a full page, it gets a page of its own right after it', () => {
		const pages = [page('one', ['a'], ['b']), page('one', ['c'])];
		assert.deepStrictEqual(putBackIn(pages, 'b'), [
			page('one', ['a']),
			page('one', ['b']),
			page('one', ['c']),
		]);
	});

	it('refuses a panel already in the comic, or one that isn’t there', () => {
		const pages = [page('one', ['a'], ['b'])];
		assert.strictEqual(putBackIn(pages, 'a'), undefined);
		assert.strictEqual(putBackIn(pages, 'x'), undefined);
	});
});

describe('a Panels comic moves panels in its order (#896)', () => {
	const three = [page('one', ['a']), page('one', ['b']), page('one', ['c'])];

	it('a panel moved later takes that place, and the ones between move up', () => {
		assert.deepStrictEqual(movePanelInOrder(three, 'a', 2), [
			page('one', ['b']),
			page('one', ['c']),
			page('one', ['a']),
		]);
	});

	it('pages and layouts stay as they are: only the order of the panels in them changes', () => {
		const pages = [page('two-stacked', ['a', null]), page('two-side-by-side', ['b', 'c'], ['d'])];
		assert.deepStrictEqual(movePanelInOrder(pages, 'c', 0), [
			page('two-stacked', ['c', null]),
			page('two-side-by-side', ['a', 'b'], ['d']),
		]);
	});

	it('a panel out of the comic comes in on a page of its own, where it goes', () => {
		const pages = [page('one', ['a'], ['d']), page('one', ['b'])];
		assert.deepStrictEqual(movePanelInOrder(pages, 'd', 1), [
			page('one', ['a']),
			page('one', ['d']),
			page('one', ['b']),
		]);
		assert.deepStrictEqual(movePanelInOrder(pages, 'd', 2), [
			page('one', ['a']),
			page('one', ['b']),
			page('one', ['d']),
		]);
	});

	it('changes nothing for a panel or a place that is not there', () => {
		assert.isUndefined(movePanelInOrder(three, 'x', 0));
		assert.isUndefined(movePanelInOrder(three, 'a', 3));
		assert.isUndefined(movePanelInOrder(three, 'a', -1));
	});

	it('a new panel gets a page of its own after its neighbour, even with an empty slot', () => {
		const pages = [page('two-stacked', ['a', null]), page('one', ['b'])];
		assert.deepStrictEqual(insertPanelIn(pages, 'n', { id: 'a', before: false }, true), [
			page('two-stacked', ['a', null]),
			page('one', ['n']),
			page('one', ['b']),
		]);
		assert.deepStrictEqual(insertPanelIn(pages, 'n', { id: 'a', before: true }, true), [
			page('one', ['n']),
			...pages,
		]);
		assert.deepStrictEqual(insertPanelIn([], 'n', undefined, true), [page('one', ['n'])]);
	});
});
