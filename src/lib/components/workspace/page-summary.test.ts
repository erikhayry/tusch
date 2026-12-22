import { assert, describe, it } from '@effect/vitest';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { pageSummary } from './page-summary';

const panel = (id: string): Panel => ({
	id,
	editorialTitle: id,
	visualDescription: '',
	captions: [],
	dialogue: [],
});
const comic: Comic = {
	id: 'c',
	title: 'A comic',
	style: 'newspaper-strip',
	characters: [],
	panels: [panel('p1'), panel('p2'), panel('p3'), panel('out')],
	pages: [
		{ layout: 'two-side-by-side', slots: ['p1', 'p2'], side: ['out'] },
		{ layout: 'four-grid', slots: [null, 'p3', null, null], side: [] },
		{ layout: 'one', slots: [null], side: [] },
	],
};

describe('pageSummary (#890)', () => {
	it('lists a full page’s panels with their places, and no empty place (REQ-890-4)', () => {
		const summary = pageSummary(comic, 0);
		assert.deepStrictEqual(
			summary?.panels.map(({ panel, number, place }) => [panel.id, number, place]),
			[
				['p1', 1, 1],
				['p2', 2, 2],
			],
		);
		assert.strictEqual(summary?.empty, 0);
		assert.isNull(summary?.firstEmpty);
	});

	it('counts a page’s empty places, and names the first one (REQ-890-3)', () => {
		const summary = pageSummary(comic, 1);
		assert.deepStrictEqual(
			summary?.panels.map(({ panel, number, place }) => [panel.id, number, place]),
			[['p3', 3, 2]],
		);
		assert.strictEqual(summary?.empty, 3);
		assert.strictEqual(summary?.firstEmpty, 0);
	});

	it('has no panels on an empty page, and none for a page the comic lacks', () => {
		assert.deepStrictEqual(pageSummary(comic, 2), { panels: [], empty: 1, firstEmpty: 0 });
		assert.isNull(pageSummary(comic, 3));
	});
});
