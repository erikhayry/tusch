// What the AI asks before it draws a panel (#880), against the mock gateway.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { askable, QUESTIONS_MAX } from '#lib/features/comics/contracts/questions.ts';
import type { PanelQuestionsInput } from '#lib/features/panels/contracts/panel-questions.ts';
import { type AiCredentials, OPENAI_PROVIDER } from '../../api/generation-access';
import { AiGateway } from '../ai/ai-gateway';
import { MOCK_FRAMING_QUESTION, MOCK_PANEL_QUESTIONS } from '../ai/mock/responses';
import { MockGatewayLive } from '../ai/mock-gateway';
import { askPanelQuestions } from './generation';
import { buildPanelQuestionsMessages } from './messages';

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
const answering = (output: unknown) =>
	Layer.effect(
		AiGateway,
		Effect.gen(function* () {
			const mock = yield* AiGateway;
			return AiGateway.of({
				...mock,
				text: () =>
					Effect.succeed({
						output: [
							{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(output) }] },
						],
					}),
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
