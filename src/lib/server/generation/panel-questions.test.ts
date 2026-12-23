// What the AI asks before it draws a panel (#880), against the mock gateway.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { askable, QUESTIONS_MAX } from '#lib/features/comics/contracts/questions.ts';
import type { PanelQuestionsInput } from '#lib/features/panels/contracts/panel-questions.ts';
import type { AiCredentials } from '../../api/generation-access';
import { OPENAI_PROVIDER } from '../../features/settings/contracts/provider';
import { AiGateway, type AiTextRequest } from '../ai/ai-gateway';
import {
	MOCK_FRAMING_QUESTION,
	MOCK_PANEL_QUESTIONS,
	MOCK_OUTLINE,
	MOCK_STORY_CHECK,
	MOCK_STORY_QUESTIONS,
	MOCK_TEXT_SUGGESTIONS,
} from '../ai/mock/responses';
import { MockGatewayLive } from '../ai/mock-gateway';
import { ServerIds } from '../ids';
import {
	askPanelQuestions,
	askStoryQuestions,
	checkStory,
	createComic,
	outlineStory,
	suggestTexts,
} from './generation';
import {
	buildInitialMessages,
	buildPanelQuestionsMessages,
	buildStoryCheckMessages,
	buildStoryOutlineMessages,
	buildStoryQuestionsMessages,
	buildTextSuggestionsMessages,
	OUTLINE_PREFIX,
	STORY_ANSWERS_PREFIX,
} from './messages';

const CREDENTIALS: AiCredentials = {
	provider: OPENAI_PROVIDER,
	apiKey: 'sk-test',
	textModel: 'gpt-test',
	imageModel: 'gpt-image-test',
};

const PORTRAIT = 'data:image/webp;base64,AAAA';

const input = (instructions: string): PanelQuestionsInput => ({
	panel: {
		id: '00000000-0000-4000-8000-000000000001',
		visualDescription: 'Ida stands at the end of the pier',
		captions: [],
		dialogue: [],
	},
	before: {
		id: '00000000-0000-4000-8000-000000000002',
		visualDescription: 'Ida walks out of the house',
		captions: [],
		dialogue: [],
	},
	characters: [],
	attached: ['Ida'],
	instructions,
});

/** A gateway whose text answer is `output`, whatever it is asked. */
const answering = (output: unknown, seen: AiTextRequest[] = []) =>
	Layer.effect(
		AiGateway,
		Effect.gen(function* () {
			const mock = yield* AiGateway;
			return AiGateway.of({
				...mock,
				text: (request) =>
					Effect.sync(() => seen.push(request)).pipe(
						Effect.as({
							output: [
								{
									type: 'message',
									content: [{ type: 'output_text', text: JSON.stringify(output) }],
								},
							],
						}),
					),
			});
		}),
	).pipe(Layer.provide(MockGatewayLive));

describe('panel questions (#880)', () => {
	it.effect('REQ-880-2: returns the plan and the questions the AI asks', () =>
		Effect.gen(function* () {
			const asked = yield* askPanelQuestions(input('mock-ask'), CREDENTIALS);
			assert.deepStrictEqual(asked, MOCK_PANEL_QUESTIONS);
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('REQ-880-1: a clear brief has a plan and nothing to ask', () =>
		Effect.gen(function* () {
			const asked = yield* askPanelQuestions(input('At night'), CREDENTIALS);
			assert.deepStrictEqual(asked.questions, []);
			assert.notStrictEqual(asked.plan, '');
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('an answer the app can\u2019t read is nothing to ask, not a failure', () =>
		Effect.gen(function* () {
			const asked = yield* askPanelQuestions(input(''), CREDENTIALS);
			assert.deepStrictEqual(asked, { plan: '', questions: [] });
		}).pipe(Effect.provide(answering({ questions: 'none' }))),
	);

	it.effect('REQ-882-3: before a landscape it asks about the framing only, and once at most', () =>
		Effect.gen(function* () {
			const framing = { ...input('mock-frame'), image: PORTRAIT, framing: true as const };
			const asked = yield* askPanelQuestions(framing, CREDENTIALS);
			assert.deepStrictEqual(asked.questions, [MOCK_FRAMING_QUESTION]);
			// The questions before a drawing have no place here, whatever the brief says.
			const none = yield* askPanelQuestions({ ...framing, instructions: 'mock-ask' }, CREDENTIALS);
			assert.deepStrictEqual(none.questions, []);
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('REQ-882-3: a model that asks more about the framing is cut to one question', () =>
		Effect.gen(function* () {
			const asked = yield* askPanelQuestions(
				{ ...input(''), image: PORTRAIT, framing: true },
				CREDENTIALS,
			);
			assert.deepStrictEqual(asked.questions, MOCK_PANEL_QUESTIONS.questions.slice(0, 1));
			// The model's answer comes wrapped in `data`.
		}).pipe(Effect.provide(answering({ data: MOCK_PANEL_QUESTIONS }))),
	);

	it('keeps at most three questions, each with two or three answers', () => {
		const answers = (count: number) => Array.from({ length: count }, (_, n) => `Answer ${n}`);
		const kept = askable([
			{ question: 'One answer', answers: answers(1) },
			{ question: 'Five answers', answers: answers(5) },
			...Array.from({ length: 4 }, (_, n) => ({ question: `Q${n}`, answers: answers(2) })),
		]);
		assert.deepStrictEqual(
			kept.map(({ question, answers: left }) => [question, left.length]),
			[
				['Five answers', 3],
				['Q0', 2],
				['Q1', 2],
			],
		);
		assert.strictEqual(kept.length, QUESTIONS_MAX);
	});

	it('the request names the panel, the one before it, the attached looks and the instruction', () => {
		const messages = buildPanelQuestionsMessages(input('Make it rain')).join('\n');
		for (const part of [
			'Ida stands at the end of the pier',
			'Ida walks out of the house',
			'Ida',
			'USER INSTRUCTION: Make it rain',
		]) {
			assert.include(messages, part);
		}
	});
});

const ARTICLE = 'https://example.com/article';
const comic = (comicInstructions?: string) => ({
	url: ARTICLE,
	style: 'noir' as const,
	imageFormat: 'portrait' as const,
	...(comicInstructions !== undefined && { comicInstructions }),
});

describe('story questions (#884)', () => {
	it.effect('REQ-884-1: returns what the AI found and what it asks about the story', () =>
		Effect.gen(function* () {
			const asked = yield* askStoryQuestions(comic('mock-ask'), CREDENTIALS);
			assert.deepStrictEqual(asked, MOCK_STORY_QUESTIONS);
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('REQ-884-5: a story with one way to tell it has nothing to ask', () =>
		Effect.gen(function* () {
			const asked = yield* askStoryQuestions(comic(), CREDENTIALS);
			assert.deepStrictEqual(asked.questions, []);
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('an answer the app can\u2019t read is nothing to ask, not a failure', () =>
		Effect.gen(function* () {
			const asked = yield* askStoryQuestions(comic(), CREDENTIALS);
			assert.deepStrictEqual(asked, { found: '', questions: [] });
		}).pipe(Effect.provide(answering({ data: { found: 3 } }))),
	);

	it.effect('a failed request fails as the one that writes the comic would', () =>
		Effect.gen(function* () {
			const failure = yield* Effect.flip(
				askStoryQuestions(comic('mock-error:rate-limit'), CREDENTIALS),
			);
			assert.strictEqual(failure._tag, 'RateLimitedError');
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('a link is read by the model itself, and more than three questions are cut', () => {
		const seen: AiTextRequest[] = [];
		const many = Array.from({ length: 5 }, (_, n) => ({ question: `Q${n}`, answers: ['A', 'B'] }));
		return Effect.gen(function* () {
			const asked = yield* askStoryQuestions(comic(), CREDENTIALS);
			assert.strictEqual(asked.questions.length, QUESTIONS_MAX);
			assert.isTrue(seen[0]?.webSearch);
			const typed = { style: 'noir' as const, imageFormat: 'portrait' as const, story: 'A fox.' };
			yield* askStoryQuestions(typed, CREDENTIALS);
			assert.isFalse(seen[1]?.webSearch);
		}).pipe(Effect.provide(answering({ data: { found: 'Found', questions: many } }, seen)));
	});

	it('the request has the source and the instructions, and writes no comic', () => {
		const messages = buildStoryQuestionsMessages({
			url: ARTICLE,
			comicInstructions: 'Keep it short',
			globalInstructions: 'No gore',
		}).join('\n');
		assert.include(messages, ARTICLE);
		assert.include(messages, 'Keep it short');
		assert.include(messages, 'No gore');
		assert.include(messages, 'You write no comic in this step');
	});

	it('REQ-884-3: the answers go into the request that writes the comic', () => {
		const answers = [{ question: 'Whose story is it?', answer: 'The marchers' }];
		const withAnswers = buildInitialMessages({ url: ARTICLE, answers }, 'noir', undefined);
		assert.include(withAnswers, `${STORY_ANSWERS_PREFIX}Whose story is it? The marchers`);
		const without = buildInitialMessages({ url: ARTICLE, answers: [] }, 'noir', undefined);
		assert.isFalse(without.some((line) => line.startsWith(STORY_ANSWERS_PREFIX)));
		assert.deepStrictEqual(without, buildInitialMessages({ url: ARTICLE }, 'noir', undefined));
	});
});

describe('the outline (#885)', () => {
	const OUTLINE = [
		{ line: 'They set out.', panels: 2 as const },
		{ line: 'Soldiers wait.', panels: 1 as const },
		{ line: 'The shots.', panels: 4 as const },
	];

	it.effect('REQ-885-1: returns one line per page, each with a panel count a page can have', () =>
		Effect.gen(function* () {
			const { pages } = yield* outlineStory(comic('mock-outline'), CREDENTIALS);
			assert.deepStrictEqual(
				pages.map(({ line }) => line),
				MOCK_OUTLINE.pages.map(({ line }) => line),
			);
			assert.deepStrictEqual(
				pages.map(({ panels }) => panels),
				[2, 1, 4],
			);
			const none = yield* outlineStory(comic(), CREDENTIALS);
			assert.deepStrictEqual(none, { pages: [] });
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('an answer the app can\u2019t read is no outline, not a failure', () =>
		Effect.gen(function* () {
			assert.deepStrictEqual(yield* outlineStory(comic(), CREDENTIALS), { pages: [] });
		}).pipe(Effect.provide(answering({ data: { pages: 'none' } }))),
	);

	it('the request has the source, the answers and the panels asked for', () => {
		const messages = buildStoryOutlineMessages({
			url: ARTICLE,
			panelCount: 6,
			answers: [{ question: 'Whose story is it?', answer: 'The marchers' }],
		});
		assert.include(messages.join('\n'), ARTICLE);
		assert.include(messages.join('\n'), 'about 6 panels');
		assert.isTrue(messages.some((line) => line.startsWith(STORY_ANSWERS_PREFIX)));
		assert.include(messages[0], 'You write no panels in this step');
		assert.isFalse(messages.join('\n').includes('WHAT TO ASK'));
	});

	it('REQ-885-2: the comic\u2019s request follows the outline and its number of panels', () => {
		const messages = buildInitialMessages(
			{ url: ARTICLE, panelCount: 3, outline: OUTLINE },
			'noir',
			undefined,
		);
		assert.include(
			messages,
			`${OUTLINE_PREFIX}Page 1 (2 panels): They set out. | Page 2 (1 panels): Soldiers wait. | Page 3 (4 panels): The shots.`,
		);
		// The outline's counts win over the form's number of panels.
		assert.isTrue(messages.some((line) => line.includes('exactly 7 sequential panels')));
	});

	it.effect(
		'REQ-885-2: the comic gets the outline\u2019s pages, filled with its panels in order',
		() =>
			Effect.gen(function* () {
				const { comic: made } = yield* createComic({ ...comic(), outline: OUTLINE }, CREDENTIALS);
				const ids = made.panels.map(({ id }) => id);
				assert.strictEqual(ids.length, 7);
				assert.deepStrictEqual(made.pages, [
					{ layout: 'two-side-by-side', slots: ids.slice(0, 2), side: [] },
					{ layout: 'one', slots: ids.slice(2, 3), side: [] },
					{ layout: 'four-grid', slots: ids.slice(3, 7), side: [] },
				]);
				const plain = yield* createComic(comic(), CREDENTIALS);
				assert.isUndefined(plain.comic.pages);
			}).pipe(Effect.provide(Layer.merge(MockGatewayLive, ServerIds.layer))),
	);
});

describe('the story check (#886)', () => {
	const WRITTEN = {
		title: 'The march',
		characters: ['Ida', 'Olav'],
		panels: [
			{ captions: [], dialogue: [{ speaker: 'Ida', text: 'We walk.' }], scene: 'A road.' },
			{ captions: ['Later.'], dialogue: [], scene: 'A road.' },
			{ captions: [], dialogue: [], scene: 'A field.' },
		],
	};
	const check = (change: object) => ({
		problem: 'Panel 1 is unclear.',
		why: 'Who is she?',
		fix: 'Say who',
		panel: 1,
		captions: null,
		dialogue: null,
		scene: null,
		...change,
	});

	it.effect('REQ-886-1: reports up to three things, each with one panel\u2019s new text', () =>
		Effect.gen(function* () {
			const { checks } = yield* checkStory(
				{ ...WRITTEN, instructions: 'mock-story-check' },
				CREDENTIALS,
			);
			assert.deepStrictEqual(
				checks.map(({ problem, fix, panel }) => ({ problem, fix, panel })),
				MOCK_STORY_CHECK.checks.map(({ problem, fix, panel }) => ({ problem, fix, panel })),
			);
			// Only what a fix changes is in its text.
			assert.deepStrictEqual(checks[0]?.text, { captions: ['Lunde, 1931.'] });
			assert.deepStrictEqual(checks[1]?.text, {
				scene: 'Soldiers wait by the road, rifles at rest.',
			});
			const one = yield* checkStory(
				{ ...WRITTEN, instructions: 'mock-story-check-one' },
				CREDENTIALS,
			);
			assert.strictEqual(one.checks.length, 1);
			assert.deepStrictEqual(yield* checkStory(WRITTEN, CREDENTIALS), { checks: [] });
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect('an answer the app can\u2019t read is nothing to report, not a failure', () =>
		Effect.gen(function* () {
			assert.deepStrictEqual(yield* checkStory(WRITTEN, CREDENTIALS), { checks: [] });
		}).pipe(Effect.provide(answering({ data: { checks: 'none' } }))),
	);

	it.effect('a check that names no panel, an unknown speaker or no change is left out', () =>
		Effect.gen(function* () {
			const { checks } = yield* checkStory(WRITTEN, CREDENTIALS);
			assert.deepStrictEqual(
				checks.map(({ panel, text }) => ({ panel, text })),
				[
					{ panel: 2, text: { dialogue: [{ speaker: 'Olav', text: 'Halt!' }] } },
					{ panel: 3, text: { captions: ['Dawn.'] } },
					{ panel: 1, text: { scene: 'A road at dawn.' } },
				],
			);
		}).pipe(
			Effect.provide(
				answering({
					data: {
						checks: [
							check({ panel: 9, captions: ['x'] }),
							check({ panel: 1.5, captions: ['x'] }),
							check({ dialogue: [{ speaker: 'A stranger', text: 'Hi' }] }),
							check({ scene: 'A road.' }),
							check({ problem: ' ', captions: ['x'] }),
							check({ fix: '', captions: ['x'] }),
							check({ panel: 2, dialogue: [{ speaker: 'Olav', text: 'Halt!' }] }),
							check({ panel: 3, captions: ['Dawn.'], scene: 'A field.' }),
							check({ scene: 'A road at dawn.' }),
							// More than a check lists.
							check({ panel: 3, captions: ['Dusk.'] }),
						],
					},
				}),
			),
		),
	);

	it('the request has the comic\u2019s text by panel number, and the user\u2019s instructions', () => {
		const messages = buildStoryCheckMessages({ ...WRITTEN, instructions: 'Keep it short.' });
		assert.include(messages[0], 'You write no comic in this step');
		assert.include(messages, 'TITLE: The march');
		assert.include(messages, 'CHARACTERS: Ida, Olav');
		assert.isTrue(messages.some((line) => line.startsWith('PANEL 3: ')));
		assert.include(messages.at(-1), 'Keep it short.');
		assert.isFalse(buildStoryCheckMessages(WRITTEN).some((line) => line.includes('USER')));
	});
});

describe('other ways to say a text (#887)', () => {
	const ROAD = { captions: ['Later.'], dialogue: [], scene: 'A road.' };
	const ASKED = {
		kind: 'line',
		text: 'We walk.',
		speaker: 'Ida',
		title: 'The march',
		panel: { captions: [], dialogue: [{ speaker: 'Ida', text: 'We walk.' }], scene: 'A gate.' },
		before: { captions: ['Dawn.'], dialogue: [], scene: 'A yard.' },
		after: ROAD,
	} as const;

	it.effect('REQ-887-1: gives three, each with how it differs, and none when asked for none', () =>
		Effect.gen(function* () {
			assert.deepStrictEqual(yield* suggestTexts(ASKED, CREDENTIALS), MOCK_TEXT_SUGGESTIONS);
			assert.deepStrictEqual(
				yield* suggestTexts({ ...ASKED, text: 'mock-no-suggestions' }, CREDENTIALS),
				{ suggestions: [] },
			);
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it('REQ-887-7: the request has the text, who says it and the panels around it', () => {
		const messages = buildTextSuggestionsMessages({
			...ASKED,
			globalInstructions: 'Plain words.',
			comicInstructions: 'No slang.',
		});
		for (const part of [
			'TITLE: The march',
			`PANEL BEFORE: ${JSON.stringify(ASKED.before)}`,
			`PANEL: ${JSON.stringify(ASKED.panel)}`,
			`PANEL AFTER: ${JSON.stringify(ROAD)}`,
			'SPEAKER: Ida',
			'LINE: We walk.',
		]) {
			assert.include(messages, part);
		}
		const text = messages.join('\n');
		assert.include(text, 'Plain words.');
		assert.include(text, 'No slang.');
		// A caption has no speaker, and the first panel none before it.
		const caption = buildTextSuggestionsMessages({
			kind: 'caption',
			text: 'Later.',
			title: 'The march',
			panel: ROAD,
		});
		assert.include(caption, 'CAPTION: Later.');
		assert.isFalse(caption.some((line) => /^(SPEAKER|PANEL BEFORE|PANEL AFTER):/.test(line)));
	});

	it.effect('an answer the app can\u2019t read is no suggestions, not a failure', () =>
		Effect.gen(function* () {
			assert.deepStrictEqual(yield* suggestTexts(ASKED, CREDENTIALS), { suggestions: [] });
		}).pipe(Effect.provide(answering({ data: { suggestions: 'none' } }))),
	);

	it.effect('an empty one, the text as it is and a repeat are left out, and three are kept', () =>
		Effect.gen(function* () {
			const { suggestions } = yield* suggestTexts(ASKED, CREDENTIALS);
			assert.deepStrictEqual(suggestions, [
				{ text: 'We go.', note: 'Shorter' },
				{ text: 'On we walk.', note: '' },
				{ text: 'Walk!', note: 'An order' },
			]);
		}).pipe(
			Effect.provide(
				answering({
					data: {
						suggestions: [
							{ text: '  ', note: 'Empty' },
							{ text: ' We walk. ', note: 'The same' },
							{ text: ' We go. ', note: ' Shorter ' },
							{ text: 'We go.', note: 'Again' },
							{ text: 'On we walk.', note: ' ' },
							{ text: 'Walk!', note: 'An order' },
							{ text: 'One more.', note: 'Too many' },
						],
					},
				}),
			),
		),
	);
});
