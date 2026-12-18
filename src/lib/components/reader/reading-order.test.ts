import { assert, describe, it } from '@effect/vitest';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { imageFormatOf, isPhoneShaped, readPanels } from './reading-order';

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
