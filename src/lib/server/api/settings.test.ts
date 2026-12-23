import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';
import { MockGatewayLive } from '../ai/mock-gateway';
import { makeServer } from '../layers';
import { SETTINGS_COOKIE } from './settings';

const { handler } = HttpRouter.toWebHandler(
	makeServer(MockGatewayLive).pipe(Layer.provide(HttpServer.layerServices)),
);

type Answer = { status: number; body: unknown; text: string; cookies: string[] };

const call = (path: string, init: { body?: unknown; cookie?: string } = {}) =>
	Effect.promise(async (): Promise<Answer> => {
		const response = await handler(
			new Request(`http://localhost/api/settings/${path}`, {
				method: init.body === undefined ? 'GET' : 'POST',
				headers: {
					'content-type': 'application/json',
					...(init.cookie !== undefined && { cookie: init.cookie }),
				},
				...(init.body !== undefined && { body: JSON.stringify(init.body) }),
			}),
		);
		const text = await response.text();
		return {
			status: response.status,
			body: JSON.parse(text) as unknown,
			text,
			cookies: response.headers.getSetCookie(),
		};
	});

const KEY = `${SETTINGS_COOKIE.key}=sk-test-secret`;
const GOOGLE = `${SETTINGS_COOKIE.provider}=google`;
const MODELS = `${SETTINGS_COOKIE.textModel}=gpt-6-luna; ${SETTINGS_COOKIE.imageModel}=gpt-image-2.5-flare`;

describe('GET /api/settings/status', () => {
	it.effect('says no key and no models without cookies', () =>
		Effect.gen(function* () {
			const { status, body } = yield* call('status');
			assert.strictEqual(status, 200);
			assert.deepStrictEqual(body, {
				hasKey: false,
				provider: 'openai',
				textModel: null,
				imageModel: null,
			});
		}),
	);

	it.effect('says a key is set, without the key, and names the models (REQ-029)', () =>
		Effect.gen(function* () {
			const { body, text } = yield* call('status', { cookie: `${KEY}; ${MODELS}` });
			assert.deepStrictEqual(body, {
				hasKey: true,
				// A key saved before there was a choice (#60).
				provider: 'openai',
				textModel: 'gpt-6-luna',
				imageModel: 'gpt-image-2.5-flare',
			});
			assert.notInclude(text, 'sk-test-secret');
		}),
	);
});

describe('POST /api/settings/key (REQ-028)', () => {
	it.effect('keeps a key OpenAI accepts in an HttpOnly, Secure, strict cookie on /api', () =>
		Effect.gen(function* () {
			const { status, body, text, cookies } = yield* call('key', { body: { key: ' sk-new ' } });
			assert.strictEqual(status, 200);
			assert.deepStrictEqual(body, { modelsSaved: false });
			assert.notInclude(text, 'sk-new');
			const [cookie, provider] = cookies;
			assert.strictEqual(cookies.length, 2);
			assert.match(cookie ?? '', /^tusch_openai_key=sk-new;/);
			for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api']) {
				assert.include(cookie ?? '', flag);
				assert.include(provider ?? '', flag);
			}
			assert.match(provider ?? '', /^tusch_ai_provider=openai;/);
		}),
	);

	it.effect('says the models are saved when both model cookies are sent (REQ-480-3)', () =>
		Effect.gen(function* () {
			const { body } = yield* call('key', { body: { key: 'sk-new' }, cookie: MODELS });
			assert.deepStrictEqual(body, { modelsSaved: true });
		}),
	);

	it.effect("another provider's key drops the models, and its own keeps them (#60)", () =>
		Effect.gen(function* () {
			const save = (cookie: string) =>
				call('key', { body: { key: 'AIza-new', provider: 'google' }, cookie });
			const switched = yield* save(`${KEY}; ${MODELS}`);
			assert.deepStrictEqual(switched.body, { modelsSaved: false });
			for (const name of [SETTINGS_COOKIE.textModel, SETTINGS_COOKIE.imageModel]) {
				const dropped = switched.cookies.find((cookie) => cookie.startsWith(`${name}=;`));
				assert.include(dropped ?? '', 'Max-Age=0');
				assert.include(dropped ?? '', 'Path=/api');
			}
			const again = yield* save(`${KEY}; ${GOOGLE}; ${MODELS}`);
			assert.deepStrictEqual(again.body, { modelsSaved: true });
			assert.strictEqual(again.cookies.length, 2);
		}),
	);

	it.effect('refuses a provider it does not know', () =>
		Effect.gen(function* () {
			const { status, cookies } = yield* call('key', { body: { key: 'sk-new', provider: 'x' } });
			assert.strictEqual(status, 400);
			assert.deepStrictEqual(cookies, []);
		}),
	);

	it.effect('keeps no key OpenAI rejects, so an earlier key stays', () =>
		Effect.gen(function* () {
			const { status, body, cookies } = yield* call('key', {
				body: { key: 'sk-invalid' },
				cookie: KEY,
			});
			assert.strictEqual(status, 401);
			assert.propertyVal(body, 'code', 'provider_auth');
			assert.deepStrictEqual(cookies, []);
		}),
	);

	it.effect('answers a rate limit with 429 and keeps no key', () =>
		Effect.gen(function* () {
			const { status, body, cookies } = yield* call('key', {
				body: { key: 'sk-mock-error:rate-limit' },
			});
			assert.strictEqual(status, 429);
			assert.propertyVal(body, 'code', 'rate_limited');
			assert.deepStrictEqual(cookies, []);
		}),
	);

	it.effect('refuses an empty key as invalid_input with a field error (REQ-449-5)', () =>
		Effect.gen(function* () {
			const { status, body } = yield* call('key', { body: { key: '  ' } });
			assert.strictEqual(status, 400);
			assert.propertyVal(body, 'code', 'invalid_input');
			assert.deepNestedPropertyVal(body, 'fieldErrors.key', ['Enter your API key.']);
		}),
	);
});

describe('/api/settings/models (REQ-030)', () => {
	it.effect('lists no models without a key', () =>
		Effect.gen(function* () {
			const { status, body } = yield* call('models');
			assert.strictEqual(status, 401);
			assert.propertyVal(body, 'code', 'provider_auth');
		}),
	);

	it.effect('splits the models the key may use into text and image', () =>
		Effect.gen(function* () {
			const { body } = yield* call('models', { cookie: KEY });
			assert.deepStrictEqual(body, { text: ['gpt-6-luna'], image: ['gpt-image-2.5-flare'] });
		}),
	);

	it.effect("lists the saved provider's models (#60)", () =>
		Effect.gen(function* () {
			const { body } = yield* call('models', { cookie: `${KEY}; ${GOOGLE}` });
			assert.deepStrictEqual(body, { text: ['gemini-luna'], image: ['gemini-flare-image'] });
		}),
	);

	it.effect('keeps the chosen models in two cookies on /api', () =>
		Effect.gen(function* () {
			const { status, cookies } = yield* call('models', {
				body: { textModel: 'gpt-6-luna', imageModel: 'gpt-image-2.5-flare' },
			});
			assert.strictEqual(status, 200);
			assert.strictEqual(cookies.length, 2);
			assert.match(cookies[0] ?? '', /^tusch_text_model=gpt-6-luna;.*Path=\/api/);
			assert.match(cookies[1] ?? '', /^tusch_image_model=gpt-image-2.5-flare;.*Path=\/api/);
		}),
	);

	it.effect('refuses an empty model as invalid_input', () =>
		Effect.gen(function* () {
			const { status, body } = yield* call('models', {
				body: { textModel: '', imageModel: 'gpt-image-2.5-flare' },
			});
			assert.strictEqual(status, 400);
			assert.propertyVal(body, 'code', 'invalid_input');
		}),
	);
});
