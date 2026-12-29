// A picture drawn from the image's other shape is told what the attached picture is for
// (REQ-1073-1 to REQ-1073-5). The wording is matched in parts, so the rule can be phrased freely
// as long as it says these things.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import type { CreateCoverImageInput } from '#lib/features/comics/contracts/create-cover-image.ts';
import type { CreatePanelImageInput } from '#lib/features/panels/contracts/create-panel-image.ts';
import type { AiCredentials } from '../../api/generation-access';
import { OPENAI_PROVIDER } from '../../features/settings/contracts/provider';
import { AiGateway, type AiImageRequest, IMAGE_SIZE } from '../ai/ai-gateway';
import { MockGatewayLive } from '../ai/mock-gateway';
import { createCoverImage, createPanelImage } from './images';

const CREDENTIALS: AiCredentials = {
	provider: OPENAI_PROVIDER,
	apiKey: 'sk-test',
	textModel: 'gpt-test',
	imageModel: 'gpt-image-test',
};
const PICTURE = 'data:image/webp;base64,UklGRg==';
const INSTRUCTIONS = 'Remove the window';

const panelImage = (extra: Partial<CreatePanelImageInput> = {}): CreatePanelImageInput => ({
	panel: {
		id: '00000000-0000-4000-8000-000000000001',
		visualDescription: 'The cat looks out of the window',
		captions: [],
		dialogue: [],
	},
	comicId: '00000000-0000-4000-8000-000000000002',
	style: 'watercolour',
	characters: [],
	globalInstructions: '',
	instructions: INSTRUCTIONS,
	imageFormat: 'both',
	...extra,
});

const coverImage = (extra: Partial<CreateCoverImageInput> = {}): CreateCoverImageInput => ({
	comic: {
		id: '00000000-0000-4000-8000-000000000002',
		style: 'watercolour',
		characters: [],
		panels: [],
	},
	instructions: '',
	globalInstructions: '',
	imageFormat: 'both',
	...extra,
});

/** The mock gateway, with every image request kept in `requests`. */
const recording = (requests: AiImageRequest[]) =>
	Layer.effect(
		AiGateway,
		Effect.gen(function* () {
			const mock = yield* AiGateway;
			return AiGateway.of({
				...mock,
				image: (request, credentials) =>
					Effect.sync(() => requests.push(request)).pipe(
						Effect.andThen(mock.image(request, credentials)),
					),
			});
		}),
	).pipe(Layer.provide(MockGatewayLive));

const KEEP = /keep what is in it/i;
const ADD_NOTHING = /add nothing/i;
const FOLLOW_PICTURE = /follow the picture/i;

/** The rule's message, if the request has one: the one that says to keep what is in the picture. */
const ruleOf = (request: AiImageRequest | undefined) =>
	request?.messages.find((message) => KEEP.test(message));

const assertRule = (
	request: AiImageRequest | undefined,
	attached: string,
	shape: string,
	against: string,
) => {
	const rule = ruleOf(request);
	assert.isDefined(rule, 'the request carries the rule');
	assert.match(rule ?? '', new RegExp(`attached ${attached}`, 'i'));
	assert.match(rule ?? '', new RegExp(shape, 'i'));
	assert.match(rule ?? '', ADD_NOTHING);
	assert.match(rule ?? '', FOLLOW_PICTURE);
	assert.match(rule ?? '', new RegExp(against, 'i'));
	// The user's instruction still wins, so it stays last and the rule says so (REQ-882-3).
	assert.match(rule ?? '', /instruction/i);
	assert.match(request?.messages.at(-1) ?? '', /^USER INSTRUCTION:/);
};

describe('a picture drawn from the other shape keeps what is in it (REQ-1073)', () => {
	it.effect('REQ-1073-1: a landscape drawn with its portrait attached gets the rule', () => {
		const requests: AiImageRequest[] = [];
		return Effect.gen(function* () {
			yield* createPanelImage(
				panelImage({ imageFormat: 'landscape', existingImage: PICTURE }),
				CREDENTIALS,
			);
			assert.strictEqual(requests.length, 1);
			assert.strictEqual(requests[0]?.size, IMAGE_SIZE.landscape);
			assert.deepStrictEqual(requests[0]?.imageUrls, [PICTURE]);
			assertRule(requests[0], 'portrait', 'wider', 'scene');
		}).pipe(Effect.provide(recording(requests)));
	});

	it.effect(
		'REQ-1073-2: both shapes: the landscape is drawn from the new portrait, not the portrait',
		() => {
			const requests: AiImageRequest[] = [];
			return Effect.gen(function* () {
				yield* createPanelImage(panelImage(), CREDENTIALS);
				const [portrait, landscape] = requests;
				assert.strictEqual(portrait?.size, IMAGE_SIZE.portrait);
				assert.isUndefined(ruleOf(portrait));
				assertRule(landscape, 'portrait', 'wider', 'scene');
			}).pipe(Effect.provide(recording(requests)));
		},
	);

	it.effect('REQ-1073-3: a portrait drawn with its landscape attached gets the rule', () => {
		const requests: AiImageRequest[] = [];
		return Effect.gen(function* () {
			yield* createPanelImage(
				panelImage({ imageFormat: 'portrait', existingImage: PICTURE }),
				CREDENTIALS,
			);
			assert.strictEqual(requests.length, 1);
			assertRule(requests[0], 'landscape', 'taller', 'scene');
		}).pipe(Effect.provide(recording(requests)));
	});

	it.effect("REQ-1073-4: the cover's other shape gets the rule, in both orders", () => {
		const requests: AiImageRequest[] = [];
		return Effect.gen(function* () {
			yield* createCoverImage(
				coverImage({ imageFormat: 'landscape', existingImage: PICTURE }),
				CREDENTIALS,
			);
			yield* createCoverImage(
				coverImage({ imageFormat: 'portrait', existingImage: PICTURE }),
				CREDENTIALS,
			);
			assert.strictEqual(requests.length, 2);
			assertRule(requests[0], 'cover', 'wider', 'comic');
			assertRule(requests[1], 'cover', 'taller', 'comic');
		}).pipe(Effect.provide(recording(requests)));
	});

	it.effect('REQ-1073-4: both cover shapes at once draw the landscape from the portrait', () => {
		const requests: AiImageRequest[] = [];
		return Effect.gen(function* () {
			yield* createCoverImage(coverImage(), CREDENTIALS);
			const [portrait, landscape] = requests;
			assert.isUndefined(ruleOf(portrait));
			assertRule(landscape, 'cover', 'wider', 'comic');
		}).pipe(Effect.provide(recording(requests)));
	});

	it.effect('REQ-1073-5: a request with no other shape attached carries no rule', () => {
		const requests: AiImageRequest[] = [];
		return Effect.gen(function* () {
			yield* createPanelImage(panelImage({ imageFormat: 'portrait' }), CREDENTIALS);
			yield* createPanelImage(panelImage({ imageFormat: 'landscape' }), CREDENTIALS);
			yield* createCoverImage(coverImage({ imageFormat: 'portrait' }), CREDENTIALS);
			yield* createCoverImage(coverImage({ imageFormat: 'landscape' }), CREDENTIALS);
			assert.strictEqual(requests.length, 4);
			for (const request of requests) {
				assert.deepStrictEqual(request.imageUrls, []);
				assert.isUndefined(ruleOf(request));
				assert.isFalse(
					request.messages.some((message) => /attached (portrait|landscape|cover)/i.test(message)),
				);
			}
		}).pipe(Effect.provide(recording(requests)));
	});
});
