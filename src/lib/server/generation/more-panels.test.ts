// The parts of a comic too long for one request (#1074), against the mock gateway.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Schema, Struct } from 'effect';
import type { CreateComicInput } from '#lib/features/comics/contracts/create-comic.ts';
import {
	type MorePanelsInput,
	MorePanelsInputSchema,
	PART_PANELS,
} from '#lib/features/comics/contracts/more-panels.ts';
import type { AiTextRequest } from '../ai/ai-gateway';
import { createComicResponse } from '../ai/mock/responses';
import { MockGatewayLive } from '../ai/mock-gateway';
import { ServerIds } from '../ids';
import { CREDENTIALS, answering } from './answering';
import {
	CHARACTERS_SO_FAR_PREFIX,
	EARLIER_STORY_PANELS_PREFIX,
	PANELS_SO_FAR_PREFIX,
} from './comic-context';
import { createComic } from './generation';
import { buildInitialMessages, buildMorePanelsMessages, PANEL_COUNT_PREFIX } from './messages';
import { writeMorePanels } from './more-panels';

const ARTICLE = 'https://example.com/article';
const REQUEST: CreateComicInput = { url: ARTICLE, style: 'noir', panelCount: 50 };
const LIVE = Layer.mergeAll(MockGatewayLive, ServerIds.layer);

/** A 50 panel comic's first part, as the browser has it. */
const firstPart = Effect.map(
	createComic({ ...REQUEST, inParts: true }, CREDENTIALS),
	({ comic }) => comic,
);

const nextPart = (part: number, request = REQUEST) =>
	Effect.map(firstPart, (comic): MorePanelsInput => ({
		request,
		part,
		title: comic.title,
		characters: comic.characters.map((character) => Struct.omit(character, ['images'])),
		panels: comic.panels.map((panel) => ({ ...panel, hasImage: false })),
	}));

/** What the canned comic answers, as the `data` the model would send with this many panels. */
const canned = (panels: number) => {
	const text = createComicResponse('A title', panels).output[0]?.content?.[0]?.text;
	return (JSON.parse(text ?? 'null') as { data: { characters: unknown[]; panels: unknown[] } })
		.data;
};

const lineOf = (request: AiTextRequest | undefined, prefix: string) =>
	request?.messages.find((message) => message.startsWith(prefix));

describe('a long comic in parts (#1074)', () => {
	it.effect('REQ-1074-1: the first part has 20 panels, and leaves the outline\u2019s pages', () =>
		Effect.gen(function* () {
			const outline = Array.from({ length: 6 }, (_, n) => ({
				line: `Page ${n}`,
				panels: 4 as const,
			}));
			const { comic } = yield* createComic({ ...REQUEST, outline, inParts: true }, CREDENTIALS);
			assert.strictEqual(comic.panels.length, PART_PANELS);
			assert.isUndefined(comic.pages);
			// A script asks for the whole comic at once, as before.
			const whole = yield* createComic({ ...REQUEST, outline }, CREDENTIALS);
			assert.strictEqual(whole.comic.panels.length, 24);
			assert.strictEqual(whole.comic.pages?.length, 6);
		}).pipe(Effect.provide(LIVE)),
	);

	it('REQ-1074-1: the first part is told how long the comic is, and not to end it', () => {
		const ask = (inParts?: true) =>
			buildInitialMessages({ ...REQUEST, inParts }, 'noir', undefined).join('\n');
		assert.include(ask(true), `${PANEL_COUNT_PREFIX}20 sequential panels: panels 1 to 20`);
		assert.include(ask(true), 'do not end the story');
		assert.include(ask(), `${PANEL_COUNT_PREFIX}50 sequential panels that form`);
	});

	it.effect(
		'REQ-1074-1: a later part is asked with the title, the characters and every panel so far, and only for its own',
		() => {
			const seen: AiTextRequest[] = [];
			return Effect.gen(function* () {
				const input = yield* nextPart(1).pipe(Effect.provide(LIVE));
				yield* writeMorePanels(input, CREDENTIALS);
				const [asked] = seen;
				assert.include(asked?.messages, `COMIC TITLE: ${input.title}`);
				assert.strictEqual(
					lineOf(asked, CHARACTERS_SO_FAR_PREFIX),
					`${CHARACTERS_SO_FAR_PREFIX}${JSON.stringify(input.characters)}`,
				);
				assert.strictEqual(
					lineOf(asked, PANELS_SO_FAR_PREFIX),
					`${PANELS_SO_FAR_PREFIX}${JSON.stringify(input.panels)}`,
				);
				assert.include(
					lineOf(asked, PANEL_COUNT_PREFIX),
					'exactly 20 sequential panels: panels 21 to 40 of a comic with 50',
				);
				// The link is read again: this request knows nothing of the first one's reading.
				assert.isTrue(asked?.webSearch);
			}).pipe(Effect.provide(Layer.merge(answering({ data: canned(20) }, seen), ServerIds.layer)));
		},
	);

	it('REQ-1129-1: a continued episode’s later part is asked with the earlier comic’s panels, a new story’s is not', () => {
		const earlier = [
			{
				id: '5e8c2f1a-9b3d-4e7f-a6c2-1d4b8e9f0a13',
				editorialTitle: '',
				visualDescription: 'The earlier comic ends',
				captions: [],
				dialogue: [],
				hasImage: false,
			},
		];
		const ask = (request: CreateComicInput) =>
			buildMorePanelsMessages({
				request,
				part: 1,
				title: 'A sequel',
				characters: [],
				panels: [],
			}).join('\n');
		const continued = ask({ ...REQUEST, storyKind: 'continue', previousPanels: earlier });
		assert.include(continued, `${EARLIER_STORY_PANELS_PREFIX}${JSON.stringify(earlier)}`);
		assert.notInclude(ask({ ...REQUEST, storyKind: 'new' }), EARLIER_STORY_PANELS_PREFIX);
	});

	it.effect('REQ-1074-1: the last part asks for what is left, and ends the story', () => {
		const seen: AiTextRequest[] = [];
		return Effect.gen(function* () {
			const input = yield* nextPart(2).pipe(Effect.provide(LIVE));
			yield* writeMorePanels(input, CREDENTIALS);
			assert.include(lineOf(seen[0], PANEL_COUNT_PREFIX), 'exactly 10 sequential panels');
			assert.include(seen[0]?.messages.join('\n'), 'Bring the story to its end');
		}).pipe(Effect.provide(Layer.merge(answering({ data: canned(10) }, seen), ServerIds.layer)));
	});

	it.effect('REQ-1074-1: a part adds its new characters, and at most 20 panels', () => {
		const NEW_ID = '5e8c2f1a-9b3d-4e7f-a6c2-1d4b8e9f0a13';
		const { characters, panels } = canned(30);
		const data = {
			characters: [...characters, { ...(characters[0] as object), id: NEW_ID, name: 'Greta' }],
			panels,
		};
		return Effect.gen(function* () {
			const input = yield* nextPart(1).pipe(Effect.provide(LIVE));
			const added = yield* writeMorePanels(input, CREDENTIALS);
			// The comic's own come back too, and are left out.
			assert.deepStrictEqual(
				added.characters.map(({ id, name, images }) => ({ id, name, images })),
				[{ id: NEW_ID, name: 'Greta', images: [] }],
			);
			assert.strictEqual(added.panels.length, PART_PANELS);
			assert.strictEqual(new Set(added.panels.map(({ id }) => id)).size, PART_PANELS);
		}).pipe(Effect.provide(Layer.merge(answering({ data }), ServerIds.layer)));
	});

	it.effect('a part with no panels fails, as a comic with none does', () =>
		Effect.gen(function* () {
			const input = yield* nextPart(1);
			const failure = yield* Effect.flip(
				writeMorePanels(
					{ ...input, request: { ...REQUEST, comicInstructions: 'mock-error:no-panels' } },
					CREDENTIALS,
				),
			);
			assert.strictEqual(failure._tag, 'AiNoPanelsError');
		}).pipe(Effect.provide(LIVE)),
	);

	it.effect('a part the comic doesn\u2019t have is refused', () =>
		Effect.gen(function* () {
			const accepts = (part: number, request = REQUEST) =>
				Effect.map(nextPart(part, request), Schema.is(MorePanelsInputSchema));
			assert.isTrue(yield* accepts(2));
			assert.isFalse(yield* accepts(3));
			// Part 0 is Create comic's, and a count the AI picks has no parts.
			assert.isFalse(yield* accepts(0));
			assert.isFalse(yield* accepts(1, { url: ARTICLE, style: 'noir' }));
		}).pipe(Effect.provide(LIVE)),
	);
});
