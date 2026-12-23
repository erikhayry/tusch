import { assert, describe, it } from '@effect/vitest';
import { Struct } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { bannerOf, detailsOf, fanOf, focusAfterDelete, titleOf } from './tiles';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;

describe('Library tiles', () => {
	it('moves focus to the next comic, the one before at the end, or none (REQ-225-5)', () => {
		assert.strictEqual(focusAfterDelete(['a', 'b', 'c'], 'a'), 'b');
		assert.strictEqual(focusAfterDelete(['a', 'b', 'c'], 'b'), 'c');
		assert.strictEqual(focusAfterDelete(['a', 'b', 'c'], 'c'), 'b');
		assert.isNull(focusAfterDelete(['a'], 'a'));
		assert.isNull(focusAfterDelete(['a'], 'missing'));
	});

	const picture = (src: string) => ({ src, width: 300, height: 400 });
	const [first] = comic.panels;
	const bare = Struct.omit(comic, ['cover']);
	/** Six panels, the first `count` of them with an image. */
	const drawn = (count: number): Comic => ({
		...bare,
		panels: first
			? Array.from({ length: 6 }, (_, index) => {
					const panel = { ...Struct.omit(first, ['image']), id: `panel-${index + 1}` };
					return index < count
						? { ...panel, image: { alt: '', portrait: picture(`panel-${index + 1}.webp`) } }
						: panel;
				})
			: [],
	});

	it('shows the comic changed last in the banner, before any with no time kept (REQ-969-2)', () => {
		const comics = [
			{ ...drawn(1), id: 'old', editedAt: 100 },
			{ ...drawn(1), id: 'changed', editedAt: 300 },
			{ ...drawn(1), id: 'untimed' },
		];
		assert.strictEqual(bannerOf(comics)?.comic.id, 'changed');
	});

	it('shows the comic made last in the banner, with its first panel still to draw (REQ-826-1, REQ-826-3)', () => {
		const cover = { alt: '', landscape: picture('cover.webp') };
		const found = bannerOf([drawn(4), { ...drawn(2), id: 'latest', cover }]);
		assert.strictEqual(found?.comic.id, 'latest');
		assert.isFalse(found?.slanted);
		assert.deepStrictEqual(found?.pictures, [picture('cover.webp')]);
		assert.strictEqual(found?.missing, 4);
		assert.strictEqual(found?.next, 'panel-3');
	});

	it('slants four panel pictures, and falls back to the first picture with no cover (REQ-826-2)', () => {
		const four = bannerOf([drawn(6)]);
		assert.isTrue(four?.slanted);
		assert.strictEqual(four?.pictures.length, 4);
		assert.strictEqual(four?.missing, 0);
		assert.isNull(four?.next);
		assert.deepStrictEqual(bannerOf([drawn(1)])?.pictures, [picture('panel-1.webp')]);
	});

	it('has no banner with no comic, or with no picture at all (REQ-826-4)', () => {
		assert.isNull(bannerOf([]));
		assert.isNull(bannerOf([drawn(0)]));
	});

	it("fans out a comic's first three panel pictures (REQ-826-5)", () => {
		assert.deepStrictEqual(
			fanOf(drawn(5)).map(({ src }) => src),
			['panel-1.webp', 'panel-2.webp', 'panel-3.webp'],
		);
		assert.deepStrictEqual(fanOf(drawn(0)), []);
	});

	it('says the style and panel count (REQ-295-1)', () => {
		assert.strictEqual(
			detailsOf({ ...comic, style: 'anime', panels: comic.panels.slice(0, 1) }),
			'Anime · 1 panel',
		);
		assert.strictEqual(
			detailsOf({ ...comic, style: 'noir' }),
			`Noir · ${comic.panels.length} panels`,
		);
	});

	it('names a comic without a title "Untitled comic" (REQ-236-3)', () => {
		assert.strictEqual(titleOf({ ...comic, title: '  ' }), 'Untitled comic');
	});
});
