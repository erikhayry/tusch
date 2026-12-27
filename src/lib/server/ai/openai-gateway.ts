// The OpenAI gateway: OpenAI's Responses API, with the caller's own key. The only module
// that imports the OpenAI SDK (docs/rules/architecture.md, "Dependency rules"). The provider
// router (`provider-gateway.ts`) picks it for OpenAI keys.
import { Effect, Schema } from 'effect';
import OpenAI, { toFile } from 'openai';
import type { ResponseCreateParamsNonStreaming } from 'openai/resources/responses/responses';
import {
	type AiCredentials,
	AiGateway,
	AiGatewayError,
	type AiImageRequest,
	type AiTextRequest,
	OpenAiOutputSchema,
} from './ai-gateway';
import { strictTextFormat } from './strict-text-format';

/** Every provider failure becomes one gateway error, so no caller sees an SDK type. */
function toGatewayError(error: unknown): AiGatewayError {
	const fail = (kind: AiGatewayError['kind'], message: string) =>
		new AiGatewayError({ kind, message });
	if (error instanceof OpenAI.AuthenticationError) {
		return fail('auth', 'API key is invalid or rejected');
	}
	if (error instanceof OpenAI.PermissionDeniedError) {
		return fail('permission', 'API key lacks permission');
	}
	if (error instanceof OpenAI.RateLimitError) {
		return fail('rate-limit', 'AI provider rate limit reached, try again shortly');
	}
	if (error instanceof OpenAI.APIConnectionError) {
		return fail('connection', 'Could not connect to the AI provider');
	}
	// OpenAI's safety system refuses a request it won't make (#756).
	if (error instanceof OpenAI.APIError && error.code === 'moderation_blocked') {
		return fail('refused', "AI provider's safety system refused the request");
	}
	if (error instanceof OpenAI.APIError) {
		return fail('upstream', `AI provider request failed (HTTP ${error.status})`);
	}
	return fail('upstream', 'AI provider request failed');
}

/**
 * Each instruction is its own system message; reference images, as data URLs or stored
 * photos by file id, follow as one user message.
 */
function input(
	messages: ReadonlyArray<string>,
	imageUrls: ReadonlyArray<string> = [],
	fileIds: ReadonlyArray<string> = [],
) {
	const system = messages.map((content) => ({ role: 'system' as const, content }));
	const images = [
		...imageUrls.map((image_url) => ({
			type: 'input_image' as const,
			image_url,
			detail: 'auto' as const,
		})),
		...fileIds.map((file_id) => ({
			type: 'input_image' as const,
			file_id,
			detail: 'auto' as const,
		})),
	];
	if (images.length === 0) {
		return system;
	}
	return [
		...system,
		{
			role: 'user' as const,
			content: [
				{
					type: 'input_text' as const,
					text: 'Use attached images as reference to user instruction',
				},
				...images,
			],
		},
	];
}

/**
 * What a text request sends. Its answer is asked for as JSON in the request's schema, as
 * every answer the app reads is (docs/rules/code-style.md, "AI answers").
 */
export const textParams = (
	{ schemaName, responseSchema, messages, imageUrls, webSearch }: AiTextRequest,
	credentials: AiCredentials,
): ResponseCreateParamsNonStreaming => ({
	model: credentials.textModel,
	input: input(messages, imageUrls),
	// The model reads the page a link names itself: the server never fetches it.
	...(webSearch && { tools: [{ type: 'web_search' as const }] }),
	text: { format: strictTextFormat(schemaName, responseSchema) },
});

/**
 * What an image request sends. The image tool is forced: without it the model sometimes
 * answers in text alone (#185). Covered by review only; E2E never calls OpenAI.
 */
export const imageParams = (
	{ schemaName, responseSchema, messages, imageUrls, fileIds, size }: AiImageRequest,
	credentials: AiCredentials,
): ResponseCreateParamsNonStreaming => ({
	model: credentials.textModel,
	input: input(messages, imageUrls, fileIds),
	tools: [
		{
			type: 'image_generation',
			model: credentials.imageModel,
			quality: 'low',
			output_format: 'webp',
			background: 'opaque',
			moderation: 'auto',
			size,
		},
	],
	tool_choice: { type: 'image_generation' },
	store: true,
	include: [],
	text: { format: strictTextFormat(schemaName, responseSchema) },
});

/** The provider keeps a stored photo for at least an hour; the server deletes it sooner. */
const PHOTO_EXPIRES_AFTER_SECONDS = 3600;

// Suspended: building the format throws for a schema strict mode rejects, a defect.
const create = (apiKey: string, params: () => ResponseCreateParamsNonStreaming) =>
	Effect.suspend(() => {
		const body = params();
		return Effect.tryPromise({
			try: () => new OpenAI({ apiKey }).responses.create(body),
			catch: toGatewayError,
		});
	}).pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(OpenAiOutputSchema)),
		Effect.mapError((error) =>
			error instanceof AiGatewayError
				? error
				: new AiGatewayError({
						kind: 'upstream',
						message: 'AI provider answered in an unknown shape',
					}),
		),
	);

export const openAiGateway = AiGateway.of({
	models: (apiKey) =>
		Effect.tryPromise({
			// The first page holds every model: OpenAI doesn't page this list.
			try: async () => (await new OpenAI({ apiKey }).models.list()).data.map(({ id }) => id),
			catch: toGatewayError,
		}),
	upload: (photo, credentials) =>
		Effect.gen(function* () {
			const [header = '', base64 = ''] = photo.split(',', 2);
			const type = header.slice('data:'.length).split(';')[0];
			const bytes = yield* Schema.decodeUnknownEffect(Schema.Uint8ArrayFromBase64)(base64).pipe(
				Effect.mapError(
					() => new AiGatewayError({ kind: 'upstream', message: 'photo is not base64' }),
				),
			);
			return yield* Effect.tryPromise({
				try: async () => {
					const file = await toFile(bytes, 'photo', { type });
					const stored = await new OpenAI({ apiKey: credentials.apiKey }).files.create({
						file,
						purpose: 'vision',
						expires_after: { anchor: 'created_at', seconds: PHOTO_EXPIRES_AFTER_SECONDS },
					});
					return stored.id;
				},
				catch: toGatewayError,
			});
		}),
	deleteFile: (fileId, credentials) =>
		Effect.tryPromise({
			try: () => new OpenAI({ apiKey: credentials.apiKey }).files.delete(fileId),
			catch: toGatewayError,
		}).pipe(Effect.asVoid),
	text: (request, credentials) =>
		create(credentials.apiKey, () => textParams(request, credentials)),
	image: (request, credentials) =>
		create(credentials.apiKey, () => imageParams(request, credentials)),
});
