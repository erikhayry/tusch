// Photos attached to a panel image are stored at the provider for that image only (REQ-354-8,
// REQ-354-9). The mock gateway keeps the stored files, and each test watches the calls in order.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import type { CreatePanelImageInput } from '#lib/features/panels/contracts/create-panel-image.ts';
import type { AiCredentials } from '../../api/generation-access';
import { OPENAI_PROVIDER } from '../../features/settings/contracts/provider';
import { AiGateway, AiGatewayError } from '../ai/ai-gateway';
import { MockGatewayLive } from '../ai/mock-gateway';
import { createPanelImage, uploadPhoto } from './generation';

const CREDENTIALS: AiCredentials = {
	provider: OPENAI_PROVIDER,
	apiKey: 'sk-test',
	textModel: 'gpt-test',
	imageModel: 'gpt-image-test',
};
const PHOTO = 'data:image/webp;base64,UklGRg==';
const INSTRUCTIONS = 'Use the house in the photos as the background';

const panelImage = (extra: Partial<CreatePanelImageInput> = {}): CreatePanelImageInput => ({
	panel: {
		id: '00000000-0000-4000-8000-000000000001',
		visualDescription: 'The cat climbs the tall tree',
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

/**
 * The mock gateway, with each image request (and the photos it names) and each file deletion
 * noted in the order they happen. `events` is the test's own list.
 */
const recording = (events: string[]) =>
	Layer.effect(
		AiGateway,
		Effect.gen(function* () {
			const mock = yield* AiGateway;
			return AiGateway.of({
				...mock,
				image: (request, credentials) =>
					Effect.sync(() => events.push(`image ${(request.fileIds ?? []).join(',')}`)).pipe(
						Effect.andThen(mock.image(request, credentials)),
					),
				deleteFile: (fileId, credentials) =>
					Effect.sync(() => events.push(`delete ${fileId}`)).pipe(
						Effect.andThen(mock.deleteFile(fileId, credentials)),
					),
			});
		}),
	).pipe(Layer.provide(MockGatewayLive));

describe('panel photos at the provider (REQ-354-8, REQ-354-9)', () => {
	it.effect('REQ-354-8: both variants use the stored photos, then the photos are deleted', () => {
		const events: string[] = [];
		return Effect.gen(function* () {
			const first = yield* uploadPhoto({ photo: PHOTO }, CREDENTIALS);
			const second = yield* uploadPhoto({ photo: PHOTO }, CREDENTIALS);
			const photoIds = [first.fileId, second.fileId];
			assert.deepStrictEqual(photoIds, ['file-mock-1', 'file-mock-2']);

			const made = yield* createPanelImage(panelImage({ photoIds }), CREDENTIALS);

			assert.isUndefined(made.failedVariant);
			assert.deepStrictEqual(events, [
				'image file-mock-1,file-mock-2',
				'image file-mock-1,file-mock-2',
				'delete file-mock-1',
				'delete file-mock-2',
			]);
		}).pipe(Effect.provide(recording(events)));
	});

	it.effect('REQ-354-8: the photos are deleted when the image fails too', () => {
		const events: string[] = [];
		return Effect.gen(function* () {
			const first = yield* uploadPhoto({ photo: PHOTO }, CREDENTIALS);
			const photoIds = [first.fileId];

			const result = yield* createPanelImage(
				panelImage({ photoIds, instructions: 'mock-error:upstream' }),
				CREDENTIALS,
			).pipe(Effect.result);

			assert.strictEqual(result._tag, 'Failure');
			if (result._tag === 'Failure') {
				assert.strictEqual(result.failure._tag, 'ProviderError');
			}
			assert.deepStrictEqual(events, [
				'image file-mock-1',
				'image file-mock-1',
				'delete file-mock-1',
			]);
		}).pipe(Effect.provide(recording(events)));
	});

	it.effect(
		'REQ-354-9: a photo the provider refuses answers an error, and no image is drawn',
		() => {
			const events: string[] = [];
			const refusing = Layer.effect(
				AiGateway,
				Effect.gen(function* () {
					const mock = yield* AiGateway;
					return AiGateway.of({
						...mock,
						upload: () =>
							Effect.fail(new AiGatewayError({ kind: 'upstream', message: 'upload refused' })),
						image: (request, credentials) =>
							Effect.sync(() => events.push('image')).pipe(
								Effect.andThen(mock.image(request, credentials)),
							),
					});
				}),
			).pipe(Layer.provide(MockGatewayLive));
			return Effect.gen(function* () {
				const result = yield* uploadPhoto({ photo: PHOTO }, CREDENTIALS).pipe(Effect.result);

				assert.strictEqual(result._tag, 'Failure');
				if (result._tag === 'Failure') {
					assert.strictEqual(result.failure._tag, 'ProviderError');
				}
				assert.deepStrictEqual(events, []);
			}).pipe(Effect.provide(refusing));
		},
	);
});
