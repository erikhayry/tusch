// What the AI says of the image it drew (#881), against the mock gateway.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import type { PanelReviewInput } from '#lib/features/panels/contracts/panel-review.ts';
import type { AiCredentials } from '../../api/generation-access';
import { OPENAI_PROVIDER } from '../../features/settings/contracts/provider';
import { AiGateway, type AiTextRequest } from '../ai/ai-gateway';
import { MOCK_MISS } from '../ai/mock/assistant-responses';
import { MockGatewayLive } from '../ai/mock-gateway';
import { reviewPanelImage } from './panel-checks';
import { buildPanelReviewMessages } from './panel-check-messages';

const CREDENTIALS: AiCredentials = {
	provider: OPENAI_PROVIDER,
	apiKey: 'sk-test',
	textModel: 'gpt-test',
	imageModel: 'gpt-image-test',
};
const IMAGE = 'data:image/webp;base64,AAAA';

const input = (instructions: string): PanelReviewInput => ({
	panel: {
		id: '00000000-0000-4000-8000-000000000001',
		visualDescription: 'Ida stands at the end of the pier',
		captions: [],
		dialogue: [],
	},
	after: {
		id: '00000000-0000-4000-8000-000000000002',
		visualDescription: 'Ida walks back to the house',
		captions: [],
		dialogue: [],
	},
	characters: [],
	attached: ['Ida'],
	instructions,
	image: IMAGE,
});

/** A gateway that records each text request, and answers with `output` when given one. */
const recording = (requests: AiTextRequest[], output?: unknown) =>
	Layer.effect(
		AiGateway,
		Effect.gen(function* () {
			const mock = yield* AiGateway;
			return AiGateway.of({
				...mock,
				text: (request, credentials) => {
					requests.push(request);
					return output === undefined
						? mock.text(request, credentials)
						: Effect.succeed({
								output: [
									{
										type: 'message',
										content: [{ type: 'output_text', text: JSON.stringify(output) }],
									},
								],
							});
				},
			});
		}),
	).pipe(Layer.provide(MockGatewayLive));

describe('panel review (#881)', () => {
	it.effect(
		'REQ-881-2: reports what matches and the miss with its fix, from the image sent',
		() => {
			const requests: AiTextRequest[] = [];
			return Effect.gen(function* () {
				const { checks } = yield* reviewPanelImage(input('mock-miss'), CREDENTIALS);
				assert.deepStrictEqual(checks.at(-1), MOCK_MISS);
				assert.isTrue(checks.slice(0, -1).every(({ ok, fix }) => ok && fix === null));
				assert.deepStrictEqual(requests[0]?.imageUrls, [IMAGE]);
			}).pipe(Effect.provide(recording(requests)));
		},
	);

	it.effect('REQ-881-4: reports only matches when nothing is off', () =>
		Effect.gen(function* () {
			const { checks } = yield* reviewPanelImage(input('mock-review'), CREDENTIALS);
			assert.isAbove(checks.length, 0);
			assert.isTrue(checks.every(({ ok }) => ok));
		}).pipe(Effect.provide(MockGatewayLive)),
	);

	it.effect(
		'REQ-881-5: an answer the app can\u2019t read is nothing to report, not a failure',
		() =>
			Effect.gen(function* () {
				const review = yield* reviewPanelImage(input(''), CREDENTIALS);
				assert.deepStrictEqual(review, { checks: [] });
			}).pipe(Effect.provide(recording([], { checks: 'fine' }))),
	);

	it.effect(
		'REQ-882-5: a landscape is checked against the portrait it was drawn from, both sent',
		() => {
			const requests: AiTextRequest[] = [];
			const portrait = 'data:image/webp;base64,BBBB';
			return Effect.gen(function* () {
				const { checks } = yield* reviewPanelImage(
					{ ...input('mock-review'), portrait },
					CREDENTIALS,
				);
				assert.isAbove(checks.length, 0);
				assert.deepStrictEqual(requests[0]?.imageUrls, [IMAGE, portrait]);
				assert.include(requests[0]?.messages[0], 'approved portrait');
				// A whole image's check says nothing of a portrait.
				assert.notInclude(buildPanelReviewMessages(input('')).join('\n'), 'approved portrait');
			}).pipe(Effect.provide(recording(requests)));
		},
	);

	it('the request names the panel, the one after it, the attached looks and the instruction', () => {
		const messages = buildPanelReviewMessages(input('Make it rain')).join('\n');
		for (const part of [
			'Ida stands at the end of the pier',
			'Ida walks back to the house',
			'Looks attached as reference images: Ida',
			'USER INSTRUCTION: Make it rain',
		]) {
			assert.include(messages, part);
		}
	});
});
