// The Gemini gateway: Google's REST API (v1beta) through Effect's `HttpClient`, with the
// caller's own key in `x-goog-api-key`. Only the `gemini-*` modules talk to Gemini; the router
// picks this one for Google keys. Answers come back in the OpenAI output shape the readers take.
import { Effect, Layer, Schema } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';
import { type AiCredentials, AiGateway, type AiGatewayError } from './ai-gateway';
import {
	answerIn,
	BASE_URL,
	generateText,
	imageParts,
	messageOf,
	readJson,
	send,
	withKey,
} from './gemini-http';
import { drawImage } from './gemini-images';
import { geminiJsonSchema } from './gemini-json-schema';
import { deletePhoto, uploadPhoto } from './gemini-photos';

const PAGE_SIZE = '1000';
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

export function makeGeminiGateway(http: HttpClient.HttpClient) {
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
		upload: (photo, { apiKey }) => uploadPhoto(http, photo, apiKey),
		deleteFile: (fileId, { apiKey }) => deletePhoto(http, fileId, apiKey),
		image: (request, credentials) => drawImage(http, request, credentials),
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
				const { apiKey, textModel } = credentials;
				if (!webSearch) {
					const text = yield* generateText(http, apiKey, textModel, {
						systemInstruction: system,
						contents,
						generationConfig: answerIn(geminiJsonSchema(schemaName, responseSchema)),
					});
					return messageOf(text);
				}
				// Google Search and a response schema don't combine on every model, so the page is
				// read first and its notes are given to the structured answer (REQ-762-1).
				const notes = yield* generateText(http, apiKey, textModel, {
					systemInstruction: system,
					contents,
					tools: [{ googleSearch: {} }],
				});
				const text = yield* generateText(http, apiKey, textModel, {
					systemInstruction: {
						parts: [...system.parts, { text: `Notes from the web search:\n${notes}` }],
					},
					contents,
					generationConfig: answerIn(geminiJsonSchema(schemaName, responseSchema)),
				});
				return messageOf(text);
			}),
	});
}

/** The Gemini Layer, on the given `HttpClient`; the router picks it for Google keys. */
export const GeminiGatewayLive = Layer.effect(
	AiGateway,
	Effect.map(HttpClient.HttpClient, makeGeminiGateway),
);
