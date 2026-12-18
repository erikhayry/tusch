import { assert, describe, it } from '@effect/vitest';
import type { Comic } from '#lib/types/comic.ts';
import { episodeCharacters, episodePanels, seriesOf, shelfOf } from './series';

const comic = (id: string, groupId?: string): Comic => ({
	id,
	title: id,
	style: 'anime',
	panels: [],
	characters: [],
	...(groupId !== undefined && { groupId }),
});

const tags = (comics: ReadonlyArray<Comic>) =>
	shelfOf(comics).map((entry) =>
		entry._tag === 'Single' ? entry.comic.id : entry.comics.map(({ id }) => id),
	);

describe('series', () => {
	it('REQ-533-1, REQ-533-2: a series sits where its first comic is, its episodes in order', () => {
		const shelf = tags([comic('a'), comic('b'), comic('c', 'a'), comic('d', 'a')]);
		assert.deepStrictEqual(shelf, [['a', 'c', 'd'], 'b']);
	});

	it('REQ-533-3: comics made on their own stay single', () => {
		assert.deepStrictEqual(tags([comic('a'), comic('b')]), ['a', 'b']);
	});

	it('REQ-533-4: without its first comic, the rest stay one series', () => {
		assert.deepStrictEqual(tags([comic('b', 'a'), comic('c', 'a')]), [['b', 'c']]);
	});

	it('REQ-533-5: a series of one is a single comic', () => {
		assert.deepStrictEqual(tags([comic('b', 'a')]), ['b']);
	});

	it('finds the series a comic is in, and none for a single', () => {
		const comics = [comic('a'), comic('b', 'a'), comic('c')];
		assert.strictEqual(seriesOf(comics, 'b')?.key, 'a');
		assert.isUndefined(seriesOf(comics, 'c'));
	});

	it('REQ-499-6, REQ-581-2: an episode gets the characters without images, and the panels', () => {
		const earlier: Comic = {
			...comic('a'),
			characters: [{ id: 'mira', name: 'Mira', look: 'Red coat', images: [] }],
			panels: [
				{
					id: 'p1',
					editorialTitle: '',
					visualDescription: 'A map',
					captions: [],
					dialogue: [],
				},
			],
		};
		assert.deepStrictEqual(episodeCharacters(earlier), [
			{ id: 'mira', name: 'Mira', look: 'Red coat' },
		]);
		assert.deepStrictEqual(episodePanels(earlier), [
			{
				id: 'p1',
				editorialTitle: '',
				visualDescription: 'A map',
				captions: [],
				dialogue: [],
				hasImage: false,
			},
		]);
	});
});
