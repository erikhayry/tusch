// Tests only: the Gemini Layer on an `HttpClient` that answers as a test says and keeps what it
// was sent. Never the real API (docs/rules/testing.md, "AI is always mocked").
import { Effect, Layer } from 'effect';
import { HttpClient, type HttpClientError, HttpClientResponse } from 'effect/http';
import { type AiCredentials, AiGateway, type AiGatewayError } from './ai-gateway';
import { GeminiGatewayLive } from './gemini-gateway';

export const KEY = 'AIza-test-key';
export const credentials: AiCredentials = {
	provider: 'google',
	apiKey: KEY,
	textModel: 'gemini-2.5-flash',
	imageModel: 'gemini-2.5-flash-image',
};

export type Json = { [key: string]: unknown };
export type Seen = {
	method: string;
	url: URL;
	headers: Record<string, string>;
	body: Json | undefined;
	bytes?: Uint8Array;
};
export type Reply = Response | HttpClientError.HttpClientError;
export type Responder = (seen: Seen) => Reply;

export const json = (body: unknown, status = 200) => Response.json(body, { status });
export const apiError = (status: number, code: string, reason?: string) =>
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
export const withGemini = <A, E>(
	respond: Responder,
	use: (gateway: typeof AiGateway.Service) => Effect.Effect<A, E>,
) =>
	Effect.gen(function* () {
		const seen: Seen[] = [];
		const client = Layer.succeed(
			HttpClient.HttpClient,
			HttpClient.make((request, url) => {
				const sent = request.body._tag === 'Uint8Array' ? request.body : undefined;
				const isJson = sent?.contentType.startsWith('application/json') === true;
				const entry = {
					method: request.method,
					url,
					headers: { ...request.headers },
					body: isJson ? (JSON.parse(new TextDecoder().decode(sent.body)) as Json) : undefined,
					...(sent && !isJson && { bytes: sent.body }),
				};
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

export const failureOf = <A>(effect: Effect.Effect<A, AiGatewayError>) =>
	Effect.flip(effect).pipe(Effect.map((error) => error));

export const hasKey = ({ url, headers }: Seen) =>
	headers['x-goog-api-key'] === KEY || url.searchParams.get('key') === KEY;
