import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';
import { CreateComicResultSchema } from '#lib/features/comics/contracts/create-comic.ts';
import {
	CreateCoverImageResultSchema,
	toCoverPrompt,
} from '#lib/features/comics/contracts/create-cover-image.ts';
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
			// The cover is drawn on its own, when the user asks (REQ-1075-2).
			assert.isUndefined(comic.cover);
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

// A 600 × 1600 picture, as a data URL the endpoint accepts; the mock reads only the prompt.
const PICTURE = `data:image/png;base64,${btoa('picture')}`;
/** Posts `body` to one of the app's comics endpoints, with the saved cookies. */
const post = (path: string, body: unknown, cookies: Record<string, string> = SAVED) =>
	Effect.promise(async () => {
		const response = await handler(
			new Request(`http://localhost/api/comics/${path}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', cookie: cookieHeader(cookies) },
				body: JSON.stringify(body),
			}),
		);
		return { status: response.status, body: (await response.json()) as Record<string, unknown> };
	});
const cropFix = (body: unknown, cookies?: Record<string, string>) =>
	post('crop-fix', body, cookies);
const fixRequest = {
	character: {
		id: 'aaaaaaaa-0000-4000-8000-0000000000c1',
		name: 'Mara',
		look: 'A fox with a lantern',
	},
	image: PICTURE,
	width: 600,
	height: 1600,
};

describe('POST /api/comics/crop-fix (REQ-219-1)', () => {
	it.effect('answers the boxes of the character in the picture', () =>
		Effect.gen(function* () {
			const { status, body } = yield* cropFix(fixRequest);
			assert.strictEqual(status, 200);
			assert.hasAllKeys(body, ['head', 'full']);
		}),
	);

	it.effect('REQ-228-1: a second fix starts from the boxes of the first', () =>
		Effect.gen(function* () {
			const current = {
				head: { x: 100, y: 100, width: 100, height: 100 },
				full: { x: 50, y: 100, width: 300, height: 1000 },
			};
			const { body } = yield* cropFix({ ...fixRequest, current });
			const head = body['head'] as typeof current.head;
			assert.isTrue(head.width < current.head.width && head.x > current.head.x);
		}),
	);

	it.effect('REQ-219-4: boxes outside the picture are an invalid answer, never stored', () =>
		Effect.gen(function* () {
			const { status, body } = yield* cropFix(fixRequest, {
				...SAVED,
				[SETTINGS_COOKIE.key]: 'sk-mock-error:invalid-crop',
			});
			assert.strictEqual(status, 502);
			assert.strictEqual(body['code'], 'invalid_ai_response');
		}),
	);
});

describe('POST /api/comics/cover-image (REQ-413-1)', () => {
	const comic = Effect.map(create(request, SAVED), (answer) =>
		toCoverPrompt(Schema.decodeUnknownSync(CreateComicResultSchema)(answer.body).comic),
	);

	it.effect('draws a new cover with the saved key, in the variants asked for', () =>
		Effect.gen(function* () {
			const { status, body } = yield* post('cover-image', {
				comic: yield* comic,
				instructions: 'Make it night',
				imageFormat: 'both',
			});
			assert.strictEqual(status, 200);
			const { image } = Schema.decodeUnknownSync(CreateCoverImageResultSchema)(body);
			assert.isDefined(image.portrait);
			assert.isDefined(image.landscape);
		}),
	);

	it.effect('REQ-029: answers 401 without a saved key, and draws nothing', () =>
		Effect.gen(function* () {
			const { status } = yield* post(
				'cover-image',
				{ comic: yield* comic, instructions: '' },
				{ ...SAVED, [SETTINGS_COOKIE.key]: '' },
			);
			assert.strictEqual(status, 401);
		}),
	);
});

const style = (body: unknown) =>
	Effect.promise(async () => {
		const response = await handler(
			new Request('http://localhost/api/comics/style', {
				method: 'POST',
				headers: { 'content-type': 'application/json', cookie: cookieHeader(SAVED) },
				body: JSON.stringify(body),
			}),
		);
		return { status: response.status, body: (await response.json()) as Record<string, unknown> };
	});

describe('POST /api/comics/style (REQ-602)', () => {
	it.effect('REQ-602-1: makes a name, a description and a picture from a few words', () =>
		Effect.gen(function* () {
			const answer = yield* style({ words: 'moody 90s neon cyberpunk' });
			assert.strictEqual(answer.status, 200);
			assert.strictEqual(answer.body.name, 'moody 90s neon cyberpunk');
			assert.match(String(answer.body.description), /^moody 90s neon cyberpunk, /);
			assert.isString(answer.body.picture);
		}),
	);

	it.effect('REQ-602-6: keeps the description when the picture cannot be made', () =>
		Effect.gen(function* () {
			const answer = yield* style({ words: 'neon mock-error:no-image' });
			assert.strictEqual(answer.status, 200);
			assert.isString(answer.body.description);
			assert.isUndefined(answer.body.picture);
		}),
	);

	it.effect('REQ-602-2: answers 400 for words that are only spaces', () =>
		Effect.gen(function* () {
			const answer = yield* style({ words: '   ' });
			assert.strictEqual(answer.status, 400);
		}),
	);

	it.effect('REQ-602-5: a provider failure is a typed error, never raw JSON', () =>
		Effect.gen(function* () {
			const answer = yield* style({ words: 'neon mock-error:upstream' });
			assert.strictEqual(answer.body.code, 'provider_error');
		}),
	);
});
