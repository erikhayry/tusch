// Talking to Gemini's REST API (v1beta): the key's header, Google's errors as the gateway's, and
// one `generateContent` call. Only the modules named `gemini-*` use it.
import { Effect, Schema } from 'effect';
import { type HttpClient, HttpClientRequest, type HttpClientResponse } from 'effect/http';
import { AiGatewayError, type OpenAiOutput } from './ai-gateway';
import { typeOfImage } from './gemini-image-bytes';

export const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const KEY_HEADER = 'x-goog-api-key';
/** Gemini's data URLs: the reference images the readers pass, as base64. */
const DATA_URL = /^data:([^;,]+);base64,(.*)$/s;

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
									inlineData: Schema.optionalKey(
										Schema.Struct({ mimeType: Schema.String, data: Schema.String }),
									),
								}),
							),
						),
					}),
				),
			}),
		),
	),
});

type Answer = typeof GenerateSchema.Type;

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

export const gatewayError = (kind: AiGatewayError['kind'], message: string) =>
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
export const send = (http: HttpClient.HttpClient, request: HttpClientRequest.HttpClientRequest) =>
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
export const readJson =
	<A, I>(schema: Schema.Codec<A, I>) =>
	(response: HttpClientResponse.HttpClientResponse) =>
		response.json.pipe(
			Effect.flatMap(Schema.decodeUnknownEffect(schema)),
			Effect.mapError(() => gatewayError('upstream', UNKNOWN_SHAPE)),
		);

export const withKey = (request: HttpClientRequest.HttpClientRequest, apiKey: string) =>
	request.pipe(HttpClientRequest.setHeader(KEY_HEADER, apiKey));

const generateUrl = (model: string) => new URL(`${BASE_URL}/models/${model}:generateContent`);

export type Part =
	| { readonly text: string }
	| { readonly inlineData: { readonly mimeType: string; readonly data: string } }
	| { readonly fileData: { readonly mimeType: string; readonly fileUri: string } };

/** A picture inline, by the type its bytes have: a drawn one is passed on as WebP, whatever it is. */
export const imagePart = (declared: string, data: string): Part => ({
	inlineData: { mimeType: typeOfImage(data) ?? declared, data },
});

/** Reference images as inline data, which Gemini reads from the request itself. */
export function imageParts(imageUrls: ReadonlyArray<string>): ReadonlyArray<Part> {
	return imageUrls.map((url) => {
		const match = DATA_URL.exec(url);
		if (!match) {
			// The readers pass data URLs they built themselves, so anything else is a bug.
			throw new Error('A reference image is not a base64 data URL');
		}
		return imagePart(match[1] ?? '', match[2] ?? '');
	});
}

/** The reasons Gemini gives for stopping when its safety system won't write or draw something. */
const REFUSALS = new Set([
	'SAFETY',
	'PROHIBITED_CONTENT',
	'BLOCKLIST',
	'SPII',
	'IMAGE_SAFETY',
	'IMAGE_PROHIBITED_CONTENT',
]);

/** The parts of an answer, its thoughts left out; a safety block fails as `refused`. */
function partsOf(answer: Answer) {
	const candidate = answer.candidates?.[0];
	if (
		answer.promptFeedback?.blockReason !== undefined ||
		REFUSALS.has(candidate?.finishReason ?? '')
	) {
		return Effect.fail(gatewayError('refused', "AI provider's safety system refused the request"));
	}
	return Effect.succeed({
		known: candidate !== undefined,
		parts: (candidate?.content?.parts ?? []).filter((part) => part.thought !== true),
	});
}

/** One `generateContent` call; the parts of its answer. */
export const generate = (
	http: HttpClient.HttpClient,
	apiKey: string,
	model: string,
	body: object,
) =>
	send(
		http,
		withKey(HttpClientRequest.post(generateUrl(model)), apiKey).pipe(
			HttpClientRequest.bodyJsonUnsafe(body),
		),
	).pipe(
		Effect.flatMap(readJson(GenerateSchema)),
		Effect.flatMap(partsOf),
		Effect.flatMap(({ known, parts }) =>
			known ? Effect.succeed(parts) : Effect.fail(gatewayError('upstream', UNKNOWN_SHAPE)),
		),
	);

/** One `generateContent` call for text; an answer with none is an answer in an unknown shape. */
export const generateText = (...call: Parameters<typeof generate>) =>
	generate(...call).pipe(
		Effect.flatMap((parts) => {
			const text = parts.map((part) => part.text ?? '').join('');
			return text ? Effect.succeed(text) : Effect.fail(gatewayError('upstream', UNKNOWN_SHAPE));
		}),
	);

/** One output message holding `text`, the shape the readers in `generation/` take apart. */
export const messageOf = (text: string): OpenAiOutput => ({
	output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
});

/** What a request sends to be answered as JSON in `schema`. */
export const answerIn = (schema: object) => ({
	responseMimeType: 'application/json',
	responseJsonSchema: schema,
});
