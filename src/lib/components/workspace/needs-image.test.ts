import { assert, describe, it } from '@effect/vitest';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { panelsNeedingImage, panelsNeedingLandscape } from './needs-image';

const image = { portrait: { src: 'a.webp', width: 9, height: 16 }, alt: '' };
const panel = (id: string, withImage: boolean): Panel => ({
	id,
	editorialTitle: id,
	visualDescription: '',
	captions: [],
	dialogue: [],
	...(withImage && { image }),
});
const comic = (layout: 'strip' | undefined): Comic => ({
	id: 'c',
	title: 'A strip',
	style: 'newspaper-strip',
	characters: [],
	panels: [panel('p1', true), panel('p2', false), panel('p3', true), panel('p4', false)],
	...(layout && { layout }),
});

describe('panelsNeedingImage (REQ-583-4)', () => {
	it("lists a strip's panels without an image, with their numbers", () => {
		assert.deepStrictEqual(
			panelsNeedingImage(comic('strip')).map(({ panel, number }) => [panel.id, number]),
			[
				['p2', 2],
				['p4', 4],
			],
		);
	});

	it('marks no panel of a comic that is not a strip', () => {
		assert.deepStrictEqual(panelsNeedingImage(comic(undefined)), []);
	});
});

describe('panelsNeedingLandscape (#898)', () => {
	const landscape = { src: 'b.webp', width: 16, height: 9 };
	const pages: Comic = {
		...comic(undefined),
		imageFormat: 'both',
		panels: [
			panel('p1', true),
			panel('p2', false),
			{ ...panel('p3', true), image: { ...image, landscape } },
			panel('p4', true),
		],
	};

	it("lists a Pages comic's panels with a portrait and no landscape, in order", () => {
		assert.deepStrictEqual(
			panelsNeedingLandscape(pages).map(({ id }) => id),
			['p1', 'p4'],
		);
	});

	it('lists none in a Panels comic, which has no landscapes', () => {
		assert.deepStrictEqual(panelsNeedingLandscape({ ...pages, imageFormat: 'portrait' }), []);
	});
});
