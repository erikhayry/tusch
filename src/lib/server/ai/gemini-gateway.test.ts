// The Gemini gateway Layer (#776, part 1 of #60) against a fake `HttpClient` that answers as
// Gemini's REST API does. Never the real API (docs/rules/testing.md, "AI is always mocked").
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from 'effect/http';
import { AiCredentialsSchema } from '../../api/generation-access';
import {
	AiPanelSchema,
	InitialComicSchema,
	StyleAnswerSchema,
	readAnswer,
} from '../generation/ai-output';
import { CharacterBoxesSchema } from '#lib/types/comic.ts';
import {
	type AiCredentials,
	AiGateway,
	type AiGatewayError,
	type AiTextRequest,
	TEXT_SCHEMA,
} from './ai-gateway';
import { GeminiGatewayLive } from './gemini-gateway';
import { createComicResponse, createPanelResponse, createStyleResponse } from './mock/responses';

const KEY = 'AIza-test-key';
const credentials: AiCredentials = {
	provider: 'google',
	apiKey: KEY,
	textModel: 'gemini-2.5-flash',
	imageModel: 'gemini-2.5-flash-image',
};

type Json = { [key: string]: unknown };
type Seen = { method: string; url: URL; headers: Record<string, string>; body: Json | undefined };
type Reply = Response | HttpClientError.HttpClientError;
type Responder = (seen: Seen) => Reply;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const apiError = (status: number, code: string, reason?: string) =>
	json(
		{
			error: {
				code: status,
				message: 'recorded message',
				status: code,
				...(reason !== undefined && { details: [{ '@type': 'ErrorInfo', reason }] }),
			},
		},
		status,
	);

/** Runs `use` against the Gemini Layer, with a client that records what it was sent. */
const withGemini = <A, E>(
	respond: Responder,
	use: (gateway: typeof AiGateway.Service) => Effect.Effect<A, E>,
) =>
	Effect.gen(function* () {
		const seen: Seen[] = [];
		const client = Layer.succeed(
			HttpClient.HttpClient,
			HttpClient.make((request, url) => {
				const body =
					request.body._tag === 'Uint8Array'
						? (JSON.parse(new TextDecoder().decode(request.body.body)) as Json)
						: undefined;
				const entry = { method: request.method, url, headers: { ...request.headers }, body };
				seen.push(entry);
				const reply = respond(entry);
				return reply instanceof Response
					? Effect.succeed(HttpClientResponse.fromWeb(request, reply))
					: Effect.fail(reply);
			}),
		);
		const result = yield* Effect.gen(function* () {
			return yield* use(yield* AiGateway);
		}).pipe(Effect.provide(GeminiGatewayLive.pipe(Layer.provide(client))));
		return { result, seen };
	});

const failureOf = <A>(effect: Effect.Effect<A, AiGatewayError>) =>
	Effect.flip(effect).pipe(Effect.map((error) => error));

const hasKey = ({ url, headers }: Seen) =>
	headers['x-goog-api-key'] === KEY || url.searchParams.get('key') === KEY;

const candidate = (text: string, extra: Json = {}) =>
	json({
		candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', ...extra }],
	});

/** What the request asks Gemini to answer in, so the fake can answer as it would. */
const schemaSent = (body: Json | undefined): Json | undefined => {
	const config = (body?.generationConfig ?? body?.generation_config) as Json | undefined;
	return (config?.responseJsonSchema ??
		config?.response_json_schema ??
		config?.responseSchema ??
		config?.response_schema) as Json | undefined;
};

/** Answers a structured request with `data`, wrapped as the request's schema asks. */
const structuredAnswer =
	(data: unknown): Responder =>
	({ body }) => {
		const schema = schemaSent(body);
		if (schema === undefined) {
			// A grounding call without a response schema answers in plain text.
			return candidate('Notes from the page the link names.');
		}
		const properties = (schema.properties ?? {}) as Json;
		return candidate(JSON.stringify('data' in properties ? { data } : data));
	};

type Output = {
	output: ReadonlyArray<{ content?: ReadonlyArray<{ type: string; text?: string }> }>;
};

/** The `data` of a canned response, to use as what Gemini answers. */
const parsed = (response: Output) => {
	const text = response.output
		.flatMap((item) => item.content ?? [])
		.find((part) => part.type === 'output_text')?.text;
	return (JSON.parse(text ?? 'null') as { data: unknown }).data;
};

const PNG =
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

type TextCase = { name: string; schema: Schema.Codec<unknown, unknown>; data: unknown };
const asCase = (name: string, schema: Schema.Codec<unknown, unknown>, data: unknown): TextCase => ({
	name,
	schema,
	data,
});

const TEXT_CASES: ReadonlyArray<TextCase> = [
	asCase(TEXT_SCHEMA.initComic, InitialComicSchema, parsed(createComicResponse('A title', 2, 2))),
	asCase(TEXT_SCHEMA.createPanel, AiPanelSchema, parsed(createPanelResponse())),
	asCase(TEXT_SCHEMA.fixCharacterCrop, CharacterBoxesSchema, {
		head: { x: 10, y: 10, width: 100, height: 100 },
		full: { x: 0, y: 0, width: 400, height: 800 },
	}),
	asCase(TEXT_SCHEMA.styleDescription, StyleAnswerSchema, parsed(createStyleResponse('inky noir'))),
];
const [COMIC, , CROP, STYLE] = TEXT_CASES as [TextCase, TextCase, TextCase, TextCase];

const textRequest = (
	{ name, schema }: TextCase,
	extra: Partial<AiTextRequest> = {},
): AiTextRequest => ({
	schemaName: name as AiTextRequest['schemaName'],
	responseSchema: schema,
	messages: ['Be brief.', 'Tell it.'],
	...extra,
});

describe('AiCredentialsSchema provider (#776)', () => {
	const decode = Schema.decodeUnknownSync(AiCredentialsSchema);
	const base = { apiKey: 'k', textModel: 't', imageModel: 'i' };

	it('defaults to openai, so every existing caller stays OpenAI', () => {
		assert.strictEqual(decode(base).provider, 'openai');
	});

	it('takes google, and nothing else', () => {
		assert.strictEqual(decode({ ...base, provider: 'google' }).provider, 'google');
		assert.throws(() => decode({ ...base, provider: 'anthropic' }));
	});
});

describe('Gemini gateway models (#776)', () => {
	it.effect('lists the models that write text, without the models/ prefix, with the key', () =>
		Effect.gen(function* () {
			const { result, seen } = yield* withGemini(
				() =>
					json({
						models: [
							{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
							{ name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] },
						],
					}),
				(gateway) => gateway.models(KEY, 'google'),
			);
			assert.deepStrictEqual(result, ['gemini-2.5-flash']);
			assert.strictEqual(seen[0]?.method, 'GET');
			assert.strictEqual(seen[0]?.url.hostname, 'generativelanguage.googleapis.com');
			assert.match(seen[0]?.url.pathname ?? '', /\/models$/);
			assert.isTrue(hasKey(seen[0] as Seen));
		}),
	);

	it.effect('follows the next page of models', () =>
		Effect.gen(function* () {
			const { result } = yield* withGemini(
				({ url }) =>
					url.searchParams.get('pageToken') === 'page-2'
						? json({
								models: [
									{
										name: 'models/gemini-2.5-pro',
										supportedGenerationMethods: ['generateContent'],
									},
								],
							})
						: json({
								models: [
									{
										name: 'models/gemini-2.5-flash',
										supportedGenerationMethods: ['generateContent'],
									},
								],
								nextPageToken: 'page-2',
							}),
				(gateway) => gateway.models(KEY, 'google'),
			);
			assert.deepStrictEqual([...result].sort(), ['gemini-2.5-flash', 'gemini-2.5-pro']);
		}),
	);

	it.effect('fails a rejected key as auth', () =>
		Effect.gen(function* () {
			const { result } = yield* withGemini(
				() => apiError(400, 'INVALID_ARGUMENT', 'API_KEY_INVALID'),
				(gateway) => failureOf(gateway.models('bad', 'google')),
			);
			assert.strictEqual(result._tag, 'AiGatewayError');
			assert.strictEqual(result.kind, 'auth');
		}),
	);
});

describe('Gemini gateway text (#776)', () => {
	for (const testCase of TEXT_CASES) {
		it.effect(`${testCase.name}: structured output reaches the readers`, () =>
			Effect.gen(function* () {
				const { result, seen } = yield* withGemini(structuredAnswer(testCase.data), (gateway) =>
					gateway.text(textRequest(testCase), credentials),
				);
				const decoded = yield* readAnswer(testCase.schema, result);
				assert.deepStrictEqual(decoded, Schema.decodeUnknownSync(testCase.schema)(testCase.data));
				const request = seen[seen.length - 1] as Seen;
				assert.strictEqual(request.method, 'POST');
				assert.include(request.url.pathname, `/models/${credentials.textModel}:generateContent`);
				assert.isTrue(hasKey(request));
				assert.include(JSON.stringify(request.body), 'Tell it.');
			}),
		);

		it.effect(
			`${testCase.name}: asks for JSON in a schema Gemini accepts, with no dangling $ref`,
			() =>
				Effect.gen(function* () {
					const { seen } = yield* withGemini(structuredAnswer(testCase.data), (gateway) =>
						gateway.text(textRequest(testCase), credentials),
					);
					const structured = seen.filter(({ body }) => schemaSent(body) !== undefined);
					assert.isAbove(structured.length, 0);
					const sent = JSON.stringify(schemaSent(structured[0]?.body));
					assert.notInclude(sent, '"$schema"');
					const refs = [...sent.matchAll(/"\$ref":"#\/\$defs\/([^"]+)"/g)].map((match) => match[1]);
					for (const ref of refs) {
						assert.include(sent, `"${ref}":{`, `$ref ${ref} is defined in the schema sent`);
					}
				}),
		);
	}

	it.effect('sends the images as inline data', () =>
		Effect.gen(function* () {
			const { seen } = yield* withGemini(structuredAnswer(CROP.data), (gateway) =>
				gateway.text(
					textRequest(CROP, { imageUrls: [`data:image/png;base64,${PNG}`] }),
					credentials,
				),
			);
			const sent = JSON.stringify(seen[0]?.body);
			assert.include(sent, PNG);
			assert.include(sent, 'image/png');
			assert.notInclude(sent, 'data:image/png;base64');
		}),
	);

	it.effect('grounds with Google Search when web search is on (REQ-762-1)', () =>
		Effect.gen(function* () {
			const { result, seen } = yield* withGemini(structuredAnswer(COMIC.data), (gateway) =>
				gateway.text(textRequest(COMIC, { webSearch: true }), credentials),
			);
			assert.isTrue(
				seen.some(({ body }) => /google_?search/i.test(JSON.stringify(body?.tools ?? null))),
				'a request carries the Google Search tool',
			);
			// Whether it grounds in one call or in two, the readers get the structured answer.
			yield* readAnswer(InitialComicSchema, result);
		}),
	);

	it.effect('does not ground when web search is off', () =>
		Effect.gen(function* () {
			const { seen } = yield* withGemini(structuredAnswer(COMIC.data), (gateway) =>
				gateway.text(textRequest(COMIC), credentials),
			);
			assert.isFalse(seen.some(({ body }) => /google_?search/i.test(JSON.stringify(body))));
		}),
	);
});

describe('Gemini gateway failures (#776)', () => {
	const request = textRequest(STYLE);
	const fails = (reply: () => Reply) =>
		withGemini(reply, (gateway) => failureOf(gateway.text(request, credentials))).pipe(
			Effect.map(({ result }) => result),
		);
	const transport = () =>
		new HttpClientError.HttpClientError({
			reason: new HttpClientError.TransportError({
				request: HttpClientRequest.get('https://generativelanguage.googleapis.com'),
			}),
		});

	const cases: ReadonlyArray<readonly [string, () => Reply, AiGatewayError['kind']]> = [
		['a rejected key', () => apiError(400, 'INVALID_ARGUMENT', 'API_KEY_INVALID'), 'auth'],
		['401', () => apiError(401, 'UNAUTHENTICATED'), 'auth'],
		['403', () => apiError(403, 'PERMISSION_DENIED'), 'permission'],
		['429', () => apiError(429, 'RESOURCE_EXHAUSTED'), 'rate-limit'],
		['500', () => apiError(500, 'INTERNAL'), 'upstream'],
		['503', () => apiError(503, 'UNAVAILABLE'), 'upstream'],
		['a network failure', transport, 'connection'],
		[
			'a prompt blocked for safety',
			() => json({ promptFeedback: { blockReason: 'SAFETY' } }),
			'refused',
		],
		[
			'an answer stopped for safety',
			() => json({ candidates: [{ finishReason: 'SAFETY' }] }),
			'refused',
		],
		['an answer with no text', () => json({ candidates: [{ finishReason: 'STOP' }] }), 'upstream'],
		['an answer in an unknown shape', () => json({ unexpected: true }), 'upstream'],
	];
	for (const [name, reply, kind] of cases) {
		it.effect(`${name} fails as ${kind}`, () =>
			Effect.gen(function* () {
				const error = yield* fails(reply);
				assert.strictEqual(error._tag, 'AiGatewayError');
				assert.strictEqual(error.kind, kind);
				assert.notInclude(error.message, KEY);
			}),
		);
	}
});
