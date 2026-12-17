import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';
import { CreateComicResultSchema } from '#lib/features/comics/contracts/create-comic.ts';
import { MockGatewayLive } from '../ai/mock-gateway';
import { makeServer } from '../layers';
import { SETTINGS_COOKIE } from './settings';

const { handler } = HttpRouter.toWebHandler(
	makeServer(MockGatewayLive).pipe(Layer.provide(HttpServer.layerServices)),
);

const SAVED = {
	[SETTINGS_COOKIE.key]: 'sk-test',
	[SETTINGS_COOKIE.textModel]: 'gpt-test',
	[SETTINGS_COOKIE.imageModel]: 'gpt-image-test',
};

const cookieHeader = (cookies: Record<string, string>) =>
	Object.entries(cookies)
		.map(([name, value]) => `${name}=${value}`)
		.join('; ');

const create = (
	body: unknown,
	cookies: Record<string, string>,
	headers: Record<string, string> = {},
) =>
	Effect.promise(async () => {
		const response = await handler(
			new Request('http://localhost/api/comics', {
				method: 'POST',
				headers: { 'content-type': 'application/json', cookie: cookieHeader(cookies), ...headers },
				body: JSON.stringify(body),
			}),
		);
		return { status: response.status, body: (await response.json()) as Record<string, unknown> };
	});

const request = {
	story: 'A small fox finds a lantern in the woods and lights the way home.',
	style: 'anime',
	panelCount: 2,
};

describe('POST /api/comics (REQ-029)', () => {
	it.effect('makes a comic with the key and models saved in Settings', () =>
		Effect.gen(function* () {
			const answer = yield* create(request, SAVED);
			assert.strictEqual(answer.status, 200);
			const { comic } = Schema.decodeUnknownSync(CreateComicResultSchema)(answer.body);
			assert.strictEqual(comic.panels.length, 2);
			assert.isDefined(comic.cover?.portrait);
		}),
	);

	it.effect.each<[string, Record<string, string>]>([
		['no key', { ...SAVED, [SETTINGS_COOKIE.key]: '' }],
		['no models', { [SETTINGS_COOKIE.key]: 'sk-test' }],
	])('answers 401 provider_auth with %s saved', ([, cookies]) =>
		Effect.gen(function* () {
			const answer = yield* create(request, cookies);
			assert.strictEqual(answer.status, 401);
			assert.strictEqual(answer.body.code, 'provider_auth');
		}),
	);

	it.effect('ignores a key sent as a header: only the saved one counts', () =>
		Effect.gen(function* () {
			const answer = yield* create(request, {}, { authorization: 'Bearer sk-test' });
			assert.strictEqual(answer.status, 401);
		}),
	);

	it.effect('answers 400 invalid_input for a body that breaks the contract', () =>
		Effect.gen(function* () {
			const answer = yield* create({ style: 'anime' }, SAVED);
			assert.strictEqual(answer.status, 400);
			assert.strictEqual(answer.body.code, 'invalid_input');
		}),
	);
});
