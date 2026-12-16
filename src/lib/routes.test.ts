import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AppRoute, type Missing, resolveComicRoute } from './routes';
import type { Comic } from './types/comic';

const [comic] = JSON.parse(
	readFileSync(path.resolve(import.meta.dirname, '../tests/fixtures/comics-db-v2.json'), 'utf8'),
).comics as Comic[];
const full = comic as Comic;
const comicId = full.id;
const panelId = full.panels[0]?.id ?? '';
const characterId = full.characters[0]?.id ?? '';
const elsewhere = 'eeeeeeee-0000-4000-8000-000000000001';

const tagOf = (url: string) =>
	Option.getOrUndefined(Option.map(AppRoute.parse(url), (r) => r._tag));

describe('addresses (docs/v2/ux-proposal.md, "Information architecture")', () => {
	it.each([
		['/', 'Library'],
		['/new', 'Composer'],
		['/settings', 'Settings'],
		[`/comic/${comicId}`, 'Comic'],
		[`/comic/${comicId}/panel/${panelId}`, 'Panel'],
		[`/comic/${comicId}/page/2`, 'Page'],
		[`/comic/${comicId}/cast/${characterId}`, 'Cast'],
		[`/comic/${comicId}/read`, 'Reader'],
	])('%s is the %s', (url, tag) => {
		assert.strictEqual(tagOf(url), tag);
	});

	it.each([
		'/comic/not-an-id',
		`/comic/${comicId}/page/0`,
		`/comic/${comicId}/page/two`,
		`/comic/${comicId}/panel/x`,
		'/comic',
		'/somewhere',
	])('%s is not found', (url) => {
		assert.strictEqual(tagOf(url), 'NotFound');
	});

	it('prints the same addresses it reads', () => {
		assert.strictEqual(
			AppRoute.Page.href({ params: { comicId, page: 2 } }),
			`/comic/${comicId}/page/2`,
		);
	});
});

describe('resolveComicRoute (REQ-024)', () => {
	const resolve = (url: string, comics: ReadonlyArray<Comic> = [full]) => {
		const route = Option.getOrThrow(AppRoute.parse(url));
		assert.notStrictEqual(route._tag, 'Library');
		return 'comicId' in route.params
			? resolveComicRoute(route as Parameters<typeof resolveComicRoute>[0], comics)
			: undefined;
	};

	it.each([
		`/comic/${comicId}`,
		`/comic/${comicId}/panel/${panelId}`,
		`/comic/${comicId}/cast/${characterId}`,
		`/comic/${comicId}/page/2`,
		`/comic/${comicId}/read`,
	])('finds the comic for %s', (url) => {
		assert.deepStrictEqual(resolve(url), { _tag: 'Found', comic: full });
	});

	it('a comic not in the library is missing, with nothing to go back to', () => {
		assert.deepStrictEqual(resolve(`/comic/${elsewhere}/panel/${panelId}`), {
			_tag: 'Missing',
			missing: 'comic',
			comic: null,
		});
	});

	it.each<[string, Missing]>([
		[`/comic/${comicId}/panel/${elsewhere}`, 'panel'],
		[`/comic/${comicId}/cast/${elsewhere}`, 'character'],
		[`/comic/${comicId}/page/3`, 'page'],
	])('%s names a missing %s, and keeps the comic to go back to', (url, missing) => {
		assert.deepStrictEqual(resolve(url), { _tag: 'Missing', missing, comic: full });
	});

	it('a comic without set pages has one page per panel', () => {
		const unpaged = Object.fromEntries(
			Object.entries(full).filter(([key]) => key !== 'pages'),
		) as Comic;
		const last = `/comic/${comicId}/page/${full.panels.length}`;
		assert.strictEqual(resolve(last, [unpaged])?._tag, 'Found');
		assert.strictEqual(
			resolve(`/comic/${comicId}/page/${full.panels.length + 1}`, [unpaged])?._tag,
			'Missing',
		);
	});
});
