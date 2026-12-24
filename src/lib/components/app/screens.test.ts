import { assert, describe, it } from '@effect/vitest';
import { AsyncResult } from 'effect/reactivity';
import type { AppRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { composerShown, editedComicId, kindOf, LIBRARY, underOf } from './screens';

const comic = (comicId: string): AppRoute => ({ _tag: 'Comic', params: { comicId }, search: {} });
const composer = (episodeOf?: string) =>
	({
		_tag: 'Composer',
		params: {},
		search: episodeOf === undefined ? {} : { episodeOf },
	}) as const;
const settings: AppRoute = { _tag: 'Settings', params: {}, search: {} };

describe('underOf', () => {
	it('is nothing for a screen of its own', () => {
		assert.isNull(underOf(comic('a'), settings, LIBRARY));
	});
	it('keeps the screen Settings was opened from', () => {
		assert.deepStrictEqual(underOf(settings, comic('a'), null), comic('a'));
	});
	it('keeps a comic under a new episode of it, and no other comic', () => {
		assert.deepStrictEqual(underOf(composer('a'), comic('a'), null), comic('a'));
		assert.isNull(underOf(composer('b'), comic('a'), null));
		assert.isNull(underOf(composer(), comic('a'), null));
	});
	it('keeps what is under while moving within a dialog', () => {
		assert.deepStrictEqual(underOf(composer(), composer('a'), comic('a')), comic('a'));
	});
});

describe('composerShown', () => {
	const comics = AsyncResult.success([{ id: 'a' } as Comic]);

	it('shows New comic, and a new episode of a comic the library has', () => {
		assert.isTrue(composerShown(composer(), AsyncResult.initial()));
		assert.isTrue(composerShown(composer('a'), comics));
	});
	it("doesn't show a new episode of a comic it hasn't loaded or doesn't have (REQ-024)", () => {
		assert.isFalse(composerShown(composer('a'), AsyncResult.initial()));
		assert.isFalse(composerShown(composer('b'), comics));
	});
});

describe('editedComicId', () => {
	it("is a comic's own address, and nothing for the Library", () => {
		assert.strictEqual(editedComicId(comic('a')), 'a');
		assert.isNull(editedComicId(LIBRARY));
	});
});

describe('kindOf', () => {
	it('opens the kind the address names, or a full comic', () => {
		assert.strictEqual(kindOf(undefined, false, true), 'full');
		assert.strictEqual(kindOf('kids', false, true), 'kids');
		assert.strictEqual(kindOf(undefined, true, true), 'episode');
	});

	it('opens only what is made by hand while AI is off (REQ-1028-2)', () => {
		assert.strictEqual(kindOf(undefined, false, false), 'written');
		assert.strictEqual(kindOf('kids', false, false), 'written');
		assert.strictEqual(kindOf('episode', false, false), 'episode');
		assert.strictEqual(kindOf(undefined, true, false), 'episode');
	});
});
