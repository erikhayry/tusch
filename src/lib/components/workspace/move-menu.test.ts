import { assert, describe, it } from '@effect/vitest';
import type { Comic, ComicPage } from '#lib/types/comic.ts';
import { pageSelection } from './selection';
import { moveFrom, moveOf } from './move-menu';

const page = (slots: (string | null)[], side: string[] = []): ComicPage => ({
	layout: slots.length === 2 ? 'two-stacked' : 'one',
	slots,
	side,
});

const comicOf = (imageFormat: Comic['imageFormat'], pages: ComicPage[]) =>
	({
		id: 'c',
		imageFormat,
		pages,
		panels: ['a', 'b', 'c', 'd'].map((id) => ({ id })),
	}) as unknown as Comic;

const pages = [page(['a', 'b']), page(['c'], ['d'])];

describe('moving a panel (#896)', () => {
	it('in a Pages comic, a slot is a place, and the panel swaps with the one there', () => {
		assert.deepStrictEqual(moveOf(comicOf('both', pages), 'a', { page: 1, slot: 0 }), {
			_tag: 'Place',
			to: { page: 1, slot: 0 },
		});
	});

	it('in a Panels comic, a slot is the place in the order of the panel there', () => {
		assert.deepStrictEqual(moveOf(comicOf('portrait', pages), 'a', { page: 1, slot: 0 }), {
			_tag: 'Order',
			index: 2,
		});
	});

	it('"Not in comic" is the panel\u2019s own page\u2019s tray, and its own place is no move', () => {
		const comic = comicOf('portrait', pages);
		assert.deepStrictEqual(moveOf(comic, 'c', { page: 0, slot: null }), {
			_tag: 'Place',
			to: { page: 1, slot: null },
		});
		assert.isUndefined(moveOf(comic, 'c', { page: 1, slot: 0 }));
		assert.isUndefined(moveOf(comic, 'd', { page: 0, slot: null }));
	});

	it('reads a menu item\u2019s place in the order, a slot or a tray, and nothing else', () => {
		assert.deepStrictEqual(moveFrom('order:3'), { _tag: 'Order', index: 3 });
		assert.deepStrictEqual(moveFrom('1:tray'), { _tag: 'Place', to: { page: 1, slot: null } });
		assert.isUndefined(moveFrom('order:-1'));
		assert.isUndefined(moveFrom('order:one'));
		assert.isUndefined(moveFrom('page one'));
	});
});

describe("a page's address (#896)", () => {
	it('selects the page in a Pages comic, and its first panel in a Panels comic', () => {
		assert.deepStrictEqual(pageSelection(comicOf('both', pages), 2), { _tag: 'Page', page: 2 });
		assert.deepStrictEqual(pageSelection(comicOf('portrait', pages), 2), {
			_tag: 'Panel',
			panelId: 'c',
		});
		assert.deepStrictEqual(pageSelection(comicOf('portrait', [page([null])]), 1), {
			_tag: 'Cover',
		});
	});
});
