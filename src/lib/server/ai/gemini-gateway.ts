// The Gemini gateway: Google's REST API (v1beta) through Effect's `HttpClient`, with the
// caller's own key in `x-goog-api-key`. Only this module talks to Gemini; the provider router
// picks it for Google keys. Answers come back in the OpenAI output shape the readers take.
import { Effect, Layer, Schema } from 'effect';
import { HttpClient, HttpClientRequest, type HttpClientResponse } from 'effect/http';
import { type AiCredentials, AiGateway, AiGatewayError, type OpenAiOutput } from './ai-gateway';
import { geminiJsonSchema } from './gemini-json-schema';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const KEY_HEADER = 'x-goog-api-key';
const PAGE_SIZE = '1000';
/** Gemini's data URLs: the reference images the readers pass, as base64. */
const DATA_URL = /^data:([^;,]+);base64,(.*)$/s;

const ModelsSchema = Schema.Struct({
	models: Schema.optionalKey(
		Schema.Array(
			Schema.Struct({
				name: Schema.String,
				supportedGenerationMethods: Schema.optionalKey(Schema.Array(Schema.String)),
			}),
		),
	),
	nextPageToken: Schema.optionalKey(Schema.String),
});

const GenerateSchema = Schema.Struct({
	promptFeedback: Schema.optionalKey(
		Schema.Struct({ blockReason: Schema.optionalKey(Schema.String) }),
	),
	candidates: Schema.optionalKey(
		Schema.Array(
			Schema.Struct({
				finishReason: Schema.optionalKey(Schema.String),
				content: Schema.optionalKey(
					Schema.Struct({
						parts: Schema.optionalKey(
							Schema.Array(
								Schema.Struct({
									text: Schema.optionalKey(Schema.String),
									thought: Schema.optionalKey(Schema.Boolean),
								}),
							),
						),
					}),
				),
			}),
		),
	),
});

/** Google's error body: `error.details` names a reason, such as an invalid key. */
const ErrorSchema = Schema.Struct({
	error: Schema.optionalKey(
		Schema.Struct({
			details: Schema.optionalKey(
				Schema.Array(Schema.Struct({ reason: Schema.optionalKey(Schema.String) })),
			),
		}),
	),
});
type GeminiError = typeof ErrorSchema.Type;

const gatewayError = (kind: AiGatewayError['kind'], message: string) =>
	new AiGatewayError({ kind, message });

const UNKNOWN_SHAPE = 'AI provider answered in an unknown shape';

function failureOf(status: number, body: GeminiError) {
	const reasons = body.error?.details?.map(({ reason }) => reason) ?? [];
	if (status === 401 || reasons.includes('API_KEY_INVALID')) {
		return gatewayError('auth', 'API key is invalid or rejected');
	}
	if (status === 403) {
		return gatewayError('permission', 'API key lacks permission');
	}
	if (status === 429) {
		return gatewayError('rate-limit', 'AI provider rate limit reached, try again shortly');
	}
	return gatewayError('upstream', `AI provider request failed (HTTP ${status})`);
}

/** The status is checked here, so a failed answer never reaches a reader. */
const send = (http: HttpClient.HttpClient, request: HttpClientRequest.HttpClientRequest) =>
	http.execute(request).pipe(
		Effect.mapError(() => gatewayError('connection', 'Could not connect to the AI provider')),
		Effect.flatMap((response) => {
			if (response.status >= 200 && response.status < 300) {
				return Effect.succeed(response);
			}
			return response.json.pipe(
				Effect.flatMap(Schema.decodeUnknownEffect(ErrorSchema)),
				Effect.orElseSucceed((): GeminiError => ({})),
				Effect.flatMap((body) => Effect.fail(failureOf(response.status, body))),
			);
		}),
	);

/** The body of an answer, decoded; anything else is an answer in an unknown shape. */
const readJson =
	<A, I>(schema: Schema.Codec<A, I>) =>
	(response: HttpClientResponse.HttpClientResponse) =>
		response.json.pipe(
			Effect.flatMap(Schema.decodeUnknownEffect(schema)),
			Effect.mapError(() => gatewayError('upstream', UNKNOWN_SHAPE)),
		);

const withKey = (request: HttpClientRequest.HttpClientRequest, apiKey: string) =>
	request.pipe(HttpClientRequest.setHeader(KEY_HEADER, apiKey));

const generateUrl = (model: string) => new URL(`${BASE_URL}/models/${model}:generateContent`);

type Part = { readonly text: string } | { readonly inlineData: { mimeType: string; data: string } };

/** Reference images as inline data, which Gemini reads from the request itself. */
function imageParts(imageUrls: ReadonlyArray<string>): ReadonlyArray<Part> {
	return imageUrls.map((url) => {
		const match = DATA_URL.exec(url);
		if (!match) {
			// The readers pass data URLs they built themselves, so anything else is a bug.
			throw new Error('A reference image is not a base64 data URL');
		}
		return { inlineData: { mimeType: match[1] ?? '', data: match[2] ?? '' } };
	});
}

/** The text of an answer; a safety block is `refused`, and no text is an unknown answer. */
function textOf(answer: typeof GenerateSchema.Type) {
	if (answer.promptFeedback?.blockReason !== undefined) {
		return Effect.fail(gatewayError('refused', "AI provider's safety system refused the request"));
	}
	const candidate = answer.candidates?.[0];
	if (candidate?.finishReason === 'SAFETY') {
		return Effect.fail(gatewayError('refused', "AI provider's safety system refused the request"));
	}
	const text = candidate?.content?.parts
		?.filter((part) => part.thought !== true)
		.map((part) => part.text ?? '')
		.join('');
	return text ? Effect.succeed(text) : Effect.fail(gatewayError('upstream', UNKNOWN_SHAPE));
}

/** One output message holding `text`, the shape the readers in `generation/` take apart. */
const messageOf = (text: string): OpenAiOutput => ({
	output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
});

export function makeGeminiGateway(http: HttpClient.HttpClient) {
	/** One `generateContent` call; the answer's text. */
	const generate = (apiKey: string, model: string, body: object) =>
		send(
			http,
			withKey(HttpClientRequest.post(generateUrl(model)), apiKey).pipe(
				HttpClientRequest.bodyJsonUnsafe(body),
			),
		).pipe(Effect.flatMap(readJson(GenerateSchema)), Effect.flatMap(textOf));

	const listModels = (
		apiKey: string,
		pageToken?: string,
	): Effect.Effect<ReadonlyArray<string>, AiGatewayError> =>
		Effect.gen(function* () {
			const url = new URL(`${BASE_URL}/models`);
			url.searchParams.set('pageSize', PAGE_SIZE);
			if (pageToken !== undefined) {
				url.searchParams.set('pageToken', pageToken);
			}
			const page = yield* send(http, withKey(HttpClientRequest.get(url), apiKey)).pipe(
				Effect.flatMap(readJson(ModelsSchema)),
			);
			const names = (page.models ?? [])
				.filter(({ supportedGenerationMethods }) =>
					supportedGenerationMethods?.includes('generateContent'),
				)
				.map(({ name }) => name.replace(/^models\//, ''));
			if (page.nextPageToken === undefined) {
				return names;
			}
			return [...names, ...(yield* listModels(apiKey, page.nextPageToken))];
		});

	return AiGateway.of({
		models: (apiKey) => listModels(apiKey),
		// Not yet: Gemini photos come with its images (#776 part 2).
		upload: () => Effect.fail(gatewayError('upstream', 'Gemini photos are not available yet')),
		deleteFile: () => Effect.void,
		text: (
			{ schemaName, responseSchema, messages, imageUrls = [], webSearch },
			credentials: AiCredentials,
		) =>
			Effect.gen(function* () {
				const system = { parts: messages.map((text) => ({ text })) };
				const contents = [
					{
						role: 'user',
						parts: [
							{
								text:
									imageUrls.length > 0
										? 'Use attached images as reference to user instruction'
										: 'Answer as instructed.',
							},
							...imageParts(imageUrls),
						],
					},
				];
				const generationConfig = (schema: object) => ({
					responseMimeType: 'application/json',
					responseJsonSchema: schema,
				});
				const { apiKey, textModel } = credentials;
				if (!webSearch) {
					const text = yield* generate(apiKey, textModel, {
						systemInstruction: system,
						contents,
						generationConfig: generationConfig(geminiJsonSchema(schemaName, responseSchema)),
					});
					return messageOf(text);
				}
				// Google Search and a response schema don't combine on every model, so the page is
				// read first and its notes are given to the structured answer (REQ-762-1).
				const notes = yield* generate(apiKey, textModel, {
					systemInstruction: system,
					contents,
					tools: [{ googleSearch: {} }],
				});
				const text = yield* generate(apiKey, textModel, {
					systemInstruction: {
						parts: [...system.parts, { text: `Notes from the web search:\n${notes}` }],
					},
					contents,
					generationConfig: generationConfig(geminiJsonSchema(schemaName, responseSchema)),
				});
				return messageOf(text);
			}),
		// Not yet: Gemini images come in the next change (#776 part 2). Reached only with a
		// Google key, which no request can send until #60 shows Google to users.
		image: () =>
			Effect.fail(gatewayError('upstream', 'Gemini image generation is not available yet')),
		// Photos for a panel image come with the same change (REQ-551, #776 part 2).
		upload: () => Effect.fail(gatewayError('upstream', 'Gemini photo upload is not available yet')),
		deleteFile: () =>
			Effect.fail(gatewayError('upstream', 'Gemini photo upload is not available yet')),
	});
}

/** The Gemini Layer, on the given `HttpClient`; the router picks it for Google keys. */
export const GeminiGatewayLive = Layer.effect(
	AiGateway,
	Effect.map(HttpClient.HttpClient, makeGeminiGateway),
);
