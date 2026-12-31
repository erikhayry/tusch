// A long comic's parts as the browser puts them together (#1074).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import type { CreateComicInput } from '#lib/features/comics/contracts/create-comic.ts';
import type { MorePanelsInput } from '#lib/features/comics/contracts/more-panels.ts';
import type { Comic } from '#lib/types/comic.ts';
import { isLongComic, partOf, writePart } from './write-long-comic';

const uuid = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;
const panel = (n: number) => ({
	id: uuid(n),
	editorialTitle: '',
	visualDescription: `Scene ${n}`,
	captions: [],
	dialogue: [],
});
const panels = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, at) => panel(from + at));
const person = (n: number) => ({ id: uuid(1000 + n), name: `Person ${n}`, images: [] });

const BASE: CreateComicInput = { url: 'https://example.com/article', style: 'noir' };

/** The server, giving each part its panels and one new character. */
const server = () => {
	const started: CreateComicInput[] = [];
	const asked: MorePanelsInput[] = [];
	const api = {
		create: ({ payload }: { readonly payload: CreateComicInput }) =>
			Effect.sync(() => {
				started.push(payload);
				const comic: Comic = {
					id: uuid(9999),
					title: 'A strike',
					style: 'noir',
					characters: [person(0)],
					panels: panels(1, 20),
				};
				return { comic };
			}),
		morePanels: ({ payload }: { readonly payload: MorePanelsInput }) =>
			Effect.sync(() => {
				asked.push(payload);
				const range = partOf(payload.request, payload.part);
				return {
					characters: [person(payload.part)],
					panels: range === null ? [] : panels(range.from, range.to),
				};
			}),
	};
	return { api, started, asked };
};

describe('isLongComic (#1074)', () => {
	it('is a count over 20, typed or from the outline', () => {
		const page = { line: 'They march.', panels: 4 as const };
		assert.isFalse(isLongComic({ ...BASE, panelCount: 20 }));
		assert.isTrue(isLongComic({ ...BASE, panelCount: 21 }));
		assert.isTrue(isLongComic({ ...BASE, outline: Array.from({ length: 6 }, () => page) }));
		// The outline decides, whatever count was typed before it.
		assert.isFalse(isLongComic({ ...BASE, panelCount: 100, outline: [page] }));
	});

	it('is never a count the AI picks or a quick strip', () => {
		assert.isFalse(isLongComic(BASE));
		assert.isFalse(isLongComic({ ...BASE, panelCount: 50, layout: 'strip' }));
	});

	it('REQ-1129-1: is a new episode of more than 20 panels, continued or new', () => {
		assert.isTrue(isLongComic({ ...BASE, panelCount: 50, storyKind: 'new' }));
		assert.isTrue(isLongComic({ ...BASE, panelCount: 50, storyKind: 'continue' }));
		assert.isFalse(isLongComic({ ...BASE, panelCount: 20, storyKind: 'continue' }));
	});
});

describe('writePart (#1074)', () => {
	it.effect('REQ-1074-1: an outline over 20 panels is made in parts and gets its pages', () =>
		Effect.gen(function* () {
			const outline = [4, 4, 4, 4, 2, 4, 1].map((count, n) => ({
				line: `Page ${n + 1}`,
				panels: count as 1 | 2 | 4,
			}));
			const input = { ...BASE, outline };
			const { api, started, asked } = server();
			const first = yield* writePart(api, input, null, 0);
			assert.deepStrictEqual(started, [{ ...input, inParts: true }]);
			assert.isUndefined(first.pages);

			const whole = yield* writePart(api, input, first, 1);
			assert.isNull(partOf(input, 2));
			assert.strictEqual(whole.panels.length, 23);
			assert.deepStrictEqual(
				whole.pages?.map(({ layout, slots }) => [layout, slots.length]),
				[
					['four-grid', 4],
					['four-grid', 4],
					['four-grid', 4],
					['four-grid', 4],
					['two-side-by-side', 2],
					['four-grid', 4],
					['one', 1],
				],
			);
			assert.deepStrictEqual(
				whole.pages?.flatMap(({ slots }) => slots),
				whole.panels.map(({ id }) => id),
			);
			assert.strictEqual(asked[0]?.part, 1);
		}),
	);

	it.effect('REQ-1074-1: each part is sent the comic so far, and its characters are added', () =>
		Effect.gen(function* () {
			const input = { ...BASE, panelCount: 60 };
			const { api, asked } = server();
			const first = yield* writePart(api, input, null, 0);
			const second = yield* writePart(api, input, first, 1);
			const third = yield* writePart(api, input, second, 2);
			assert.deepStrictEqual(
				asked.map((sent) => [sent.title, sent.characters.length, sent.panels.length]),
				[
					['A strike', 1, 20],
					['A strike', 2, 40],
				],
			);
			assert.deepStrictEqual(
				third.characters.map(({ name }) => name),
				['Person 0', 'Person 1', 'Person 2'],
			);
			assert.deepStrictEqual(
				third.panels.map(({ id }) => id),
				panels(1, 60).map(({ id }) => id),
			);
			// With no outline the comic keeps the pages any other gets.
			assert.isUndefined(third.pages);
		}),
	);
});

describe('writePart of a new episode (#1129)', () => {
	const earlier = panels(500, 504).map((each) => ({ ...each, hasImage: false }));

	it.effect('REQ-1129-1: every part of a continued episode is asked with the earlier panels', () =>
		Effect.gen(function* () {
			const input: CreateComicInput = {
				...BASE,
				panelCount: 60,
				storyKind: 'continue',
				previousPanels: earlier,
			};
			const { api, started, asked } = server();
			let comic = yield* writePart(api, input, null, 0);
			comic = yield* writePart(api, input, comic, 1);
			yield* writePart(api, input, comic, 2);
			assert.deepStrictEqual(started[0]?.previousPanels, earlier);
			assert.lengthOf(asked, 2);
			assert.isTrue(asked.every(({ request }) => request.previousPanels?.length === 5));
		}),
	);

	it.effect('REQ-1129-1: no part of a new story is asked with the earlier panels', () =>
		Effect.gen(function* () {
			const input: CreateComicInput = { ...BASE, panelCount: 60, storyKind: 'new' };
			const { api, started, asked } = server();
			let comic = yield* writePart(api, input, null, 0);
			comic = yield* writePart(api, input, comic, 1);
			yield* writePart(api, input, comic, 2);
			assert.isUndefined(started[0]?.previousPanels);
			assert.isTrue(asked.every(({ request }) => request.previousPanels === undefined));
		}),
	);
});
