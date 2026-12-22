import { assert, describe, it } from '@effect/vitest';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	endCount,
	imageFormatOf,
	isPhoneShaped,
	isPortraitPanel,
	isTallCell,
	readPages,
	readPanels,
} from './reading-order';

const panel = (id: string) => ({ id }) as Panel;
const comic = (pages?: Comic['pages']) =>
	({ panels: ['a', 'b', 'c'].map(panel), ...(pages && { pages }) }) as unknown as Comic;

describe('readPanels', () => {
	it('reads every panel, numbered in order, when no page was set up', () => {
		assert.deepStrictEqual(
			readPanels(comic()).map(({ panel: { id }, number }) => [id, number]),
			[
				['a', 1],
				['b', 2],
				['c', 3],
			],
		);
	});

	it("leaves out a panel kept on the side of a page, and keeps the others' numbers", () => {
		const pages: Comic['pages'] = [{ layout: 'two-stacked', slots: ['a', 'c'], side: ['b'] }];
		assert.deepStrictEqual(
			readPanels(comic(pages)).map(({ panel: { id }, number }) => [id, number]),
			[
				['a', 1],
				['c', 3],
			],
		);
	});
});

describe('isPhoneShaped (REQ-417, REQ-459)', () => {
	const asset = { src: 'x.webp', width: 2, height: 3 };

	it('is phone-shaped without a landscape version', () => {
		assert.isTrue(isPhoneShaped({ portrait: asset, alt: '' }, 'both'));
		assert.isFalse(isPhoneShaped({ portrait: asset, landscape: asset, alt: '' }, 'both'));
		assert.isFalse(isPhoneShaped({ landscape: asset, alt: '' }, 'landscape'));
	});

	it("gives an empty frame the comic format's shape", () => {
		assert.isTrue(isPhoneShaped(undefined, 'portrait'));
		assert.isFalse(isPhoneShaped(undefined, 'both'));
		assert.isFalse(isPhoneShaped(undefined, 'landscape'));
	});

	it('reads a comic without a saved format as both (REQ-103-1)', () => {
		assert.strictEqual(imageFormatOf({}), 'both');
		assert.strictEqual(imageFormatOf({ imageFormat: 'portrait' }), 'portrait');
	});
});

describe('readPages', () => {
	const cellsOf = (pages: ReturnType<typeof readPages>) =>
		pages.map(({ layout, cells }) => [layout, cells.map(({ panel: { id }, slot }) => [id, slot])]);

	it('reads one page per panel when no page was set up', () => {
		assert.deepStrictEqual(cellsOf(readPages(comic())), [
			['one', [['a', 0]]],
			['one', [['b', 0]]],
			['one', [['c', 0]]],
		]);
	});

	it('REQ-496-5: keeps each panel in its slot, leaving out empty slots, trays and empty pages', () => {
		const pages: Comic['pages'] = [
			{ layout: 'big-and-two-small', slots: ['a', null, 'c'], side: ['b'] },
			{ layout: 'one', slots: [null], side: [] },
		];
		assert.deepStrictEqual(cellsOf(readPages(comic(pages))), [
			[
				'big-and-two-small',
				[
					['a', 0],
					['c', 2],
				],
			],
		]);
	});

	it('#897: reads a Panels comic one panel per page, in the order its pages give, without its trays', () => {
		const pages: Comic['pages'] = [{ layout: 'two-side-by-side', slots: ['c', 'a'], side: ['b'] }];
		const panels = { ...comic(pages), imageFormat: 'portrait' } as Comic;
		assert.deepStrictEqual(cellsOf(readPages(panels)), [
			['one', [['c', 0]]],
			['one', [['a', 0]]],
		]);
	});

	it("#897: shows a Panels comic's portrait image in every cell, a Pages comic's only in tall ones", () => {
		const panels = { ...comic(), imageFormat: 'portrait' } as Comic;
		assert.isTrue(isPortraitPanel(panels, 'one', 0));
		assert.isFalse(isPortraitPanel(comic(), 'one', 0));
		assert.isTrue(isPortraitPanel(comic(), 'two-side-by-side', 1));
	});

	it('shows the portrait image in the cells taller than wide', () => {
		assert.isFalse(isTallCell('one', 0));
		assert.isFalse(isTallCell('two-stacked', 1));
		assert.isTrue(isTallCell('two-side-by-side', 0));
		assert.isFalse(isTallCell('big-and-two-small', 0));
		assert.isTrue(isTallCell('big-and-two-small', 2));
		assert.isTrue(isTallCell('four-grid', 3));
	});
});

describe('endCount (#759)', () => {
	const words = (kids: boolean) =>
		({
			...(kids && { kids: true }),
			panels: [
				{ id: 'a', visualDescription: 'The cat climbs up', captions: ['Meanwhile'], dialogue: [] },
				{ id: 'b', visualDescription: '', captions: [], dialogue: [{ text: 'Hold on!' }] },
			],
		}) as unknown as Comic;

	it('REQ-759-2: a kids comic counts the words the child wrote', () => {
		assert.strictEqual(endCount(words(true)), m.kidsWroteWordsMany({ count: 7 }));
	});

	it('any other comic counts its panels', () => {
		assert.strictEqual(endCount(words(false)), m.panelCountMany({ count: 2 }));
	});
});
