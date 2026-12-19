import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Schema, Struct } from 'effect';
import { CreateComicResultSchema } from '#lib/features/comics/contracts/create-comic.ts';
import { HttpRouter, HttpServer } from 'effect/http';
import { AiGateway } from '../ai/ai-gateway';
import { MockGatewayLive } from '../ai/mock-gateway';
import { makeServer } from '../layers';

const { handler } = HttpRouter.toWebHandler(
	makeServer(MockGatewayLive).pipe(Layer.provide(HttpServer.layerServices)),
);

const MODELS = { 'x-openai-text-model': 'gpt-test', 'x-openai-image-model': 'gpt-image-test' };
const AUTH = { authorization: 'Bearer sk-test', ...MODELS };

type Answer = { status: number; type: string | null; body: Record<string, unknown> };

const post = (path: string, body: unknown, headers: Record<string, string> = AUTH) =>
	Effect.promise(async (): Promise<Answer> => {
		const response = await handler(
			new Request(`http://localhost/api/generate/${path}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...headers },
				body: typeof body === 'string' ? body : JSON.stringify(body),
			}),
		);
		return {
			status: response.status,
			type: response.headers.get('content-type'),
			body: (await response.json()) as Record<string, unknown>,
		};
	});

const STORY = 'A small fox finds a lantern in the woods and lights the way home.';
const comicRequest = (extra: Record<string, unknown> = {}) => ({
	story: STORY,
	style: 'anime',
	panelCount: 2,
	...extra,
});

// The result is the contract's own schema, so the test reads it with that schema.
const comicOf = (answer: Answer) =>
	Schema.decodeUnknownSync(CreateComicResultSchema)(answer.body).comic;

describe('POST /api/generate/* access (REQ-71-2, REQ-358-1)', () => {
	it.effect.each<[string, Record<string, string>]>([
		['no Authorization header', MODELS],
		['a cookie but no header', { cookie: 'tusch_openai_key=sk-test', ...MODELS }],
		['a Basic header', { authorization: 'Basic c2stdGVzdA==', ...MODELS }],
	])('answers 401 provider_auth with %s', ([, headers]) =>
		Effect.gen(function* () {
			const answer = yield* post('comic', comicRequest(), headers);
			assert.strictEqual(answer.status, 401);
			assert.strictEqual(answer.body.code, 'provider_auth');
			assert.include(String(answer.body.message), 'Authorization: Bearer');
		}),
	);

	it.effect('answers 400 when the models are missing, naming both headers', () =>
		Effect.gen(function* () {
			const answer = yield* post('comic', comicRequest(), { authorization: 'Bearer sk-test' });
			assert.strictEqual(answer.status, 400);
			assert.strictEqual(answer.body.code, 'invalid_input');
			assert.include(String(answer.body.message), 'X-OpenAI-Text-Model');
			assert.include(String(answer.body.message), 'X-OpenAI-Image-Model');
		}),
	);
});

describe('POST /api/generate/* input (REQ-71-3)', () => {
	it.effect.each<[string, unknown]>([
		['comic', { style: 'anime' }],
		['cover-image', { instructions: '' }],
		['panel', { comicId: 'c', index: -1, panels: [] }],
		['panel-image', { comicId: 'c' }],
	])('%s answers 400 invalid_input as JSON for an invalid body', ([path, body]) =>
		Effect.gen(function* () {
			const answer = yield* post(path, body);
			assert.strictEqual(answer.status, 400);
			assert.include(answer.type ?? '', 'application/json');
			assert.strictEqual(answer.body.code, 'invalid_input');
			assert.isObject(answer.body.fieldErrors);
		}),
	);

	it.effect('names the field that is wrong', () =>
		Effect.gen(function* () {
			const answer = yield* post('comic', comicRequest({ panelCount: 0 }));
			const fieldErrors = answer.body.fieldErrors as Record<string, string[]>;
			assert.property(fieldErrors, 'panelCount');
		}),
	);

	it.effect('answers 400 for a body that is not JSON', () =>
		Effect.gen(function* () {
			const answer = yield* post('comic', 'not json');
			assert.strictEqual(answer.status, 400);
			assert.strictEqual(answer.body.code, 'invalid_input');
		}),
	);
});

describe('POST /api/generate/comic (REQ-71-1)', () => {
	it.effect('makes a comic with the panels asked for and a cover', () =>
		Effect.gen(function* () {
			const answer = yield* post('comic', comicRequest());
			assert.strictEqual(answer.status, 200);
			const comic = comicOf(answer);
			assert.strictEqual(comic.style, 'anime');
			assert.lengthOf(comic.panels, 2);
			assert.isString(comic.cover?.portrait?.src);
			assert.notProperty(answer.body, 'output');
		}),
	);

	it.effect('a quick strip has at most 4 panels and no cover (REQ-583)', () =>
		Effect.gen(function* () {
			const comic = comicOf(yield* post('comic', comicRequest({ layout: 'strip' })));
			assert.isAtMost(comic.panels.length, 4);
			assert.isUndefined(comic.cover);
		}),
	);

	it.effect.each([
		['mock-error:auth', 401, 'provider_auth'],
		['mock-error:rate-limit', 429, 'rate_limited'],
		['mock-error:upstream', 502, 'provider_error'],
		['mock-error:invalid-text', 502, 'invalid_ai_response'],
		['mock-error:no-panels', 502, 'ai_no_panels'],
	] as const)('%s answers %i %s', ([marker, status, code]) =>
		Effect.gen(function* () {
			const answer = yield* post('comic', comicRequest({ story: `${STORY} ${marker}` }));
			assert.strictEqual(answer.status, status);
			assert.strictEqual(answer.body.code, code);
			assert.isString(answer.body.message);
		}),
	);

	// The cover prompt doesn't carry the story; the comic's instructions reach both requests.
	it.effect('answers 502 ai_no_image when the cover has no image on either try', () =>
		Effect.gen(function* () {
			const answer = yield* post(
				'comic',
				comicRequest({ comicInstructions: 'mock-error:no-image' }),
			);
			assert.strictEqual(answer.status, 502);
			assert.strictEqual(answer.body.code, 'ai_no_image');
		}),
	);

	it.effect('retries an image once when the first answer has none (REQ-185-1)', () =>
		Effect.gen(function* () {
			const answer = yield* post(
				'comic',
				comicRequest({ comicInstructions: 'mock-error:no-image-once' }),
			);
			assert.strictEqual(answer.status, 200);
		}),
	);

	it.effect('a failed variant still keeps the other (REQ-103-3)', () =>
		Effect.gen(function* () {
			const answer = yield* post(
				'comic',
				comicRequest({ imageFormat: 'both', comicInstructions: 'mock-error:no-landscape' }),
			);
			assert.strictEqual(answer.status, 200);
			assert.strictEqual(answer.body.failedVariant, 'landscape');
		}),
	);
});

describe('POST /api/generate/{cover-image,panel,panel-image} (REQ-71-1)', () => {
	it.effect('each takes the comic the comic endpoint made', () =>
		Effect.gen(function* () {
			const comic = comicOf(yield* post('comic', comicRequest()));
			const characters = comic.characters.map((character) => Struct.omit(character, ['images']));
			const panels = comic.panels.map((panel) => ({
				...Struct.omit(panel, ['image', 'imageCropIds', 'previousImage']),
				hasImage: false,
			}));

			const cover = yield* post('cover-image', {
				comic: { id: comic.id, style: comic.style, characters, panels },
				instructions: '',
				imageFormat: 'portrait',
			});
			assert.strictEqual(cover.status, 200);
			assert.strictEqual(cover.body.comicId, comic.id);

			const panel = yield* post('panel', { comicId: comic.id, panels, index: 1 });
			assert.strictEqual(panel.status, 200);
			assert.strictEqual(panel.body.index, 1);

			const [first] = comic.panels;
			assert.isDefined(first);
			if (!first) {
				return;
			}
			const image = yield* post('panel-image', {
				panel: {
					id: first.id,
					visualDescription: first.visualDescription,
					captions: first.captions,
					dialogue: first.dialogue,
				},
				comicId: comic.id,
				style: comic.style,
				characters,
				instructions: 'a red scarf',
				imageFormat: 'portrait',
			});
			assert.strictEqual(image.status, 200);
			const looks = image.body.characterLooks as { id: string }[];
			assert.strictEqual(looks[0]?.id, characters[0]?.id);
		}),
	);
});

describe('POST /api/generate/panel-image for a kids comic (#756)', () => {
	const kidsPanel = (instructions: string, extra: Record<string, unknown> = {}) => ({
		panel: {
			id: '00000000-0000-4000-8000-000000000001',
			visualDescription: 'The cat climbs the tall tree',
			captions: [],
			dialogue: [],
		},
		comicId: '00000000-0000-4000-8000-000000000002',
		style: 'watercolour',
		characters: [],
		instructions,
		imageFormat: 'portrait',
		kids: true,
		...extra,
	});

	it.effect('draws a kids picture, whose prompt has the kid-safe rule (REQ-756-1)', () =>
		Effect.gen(function* () {
			// The mock gives a panel image with neither the look rule nor the kid-safe rule no image.
			const answer = yield* post('panel-image', kidsPanel(''));
			assert.strictEqual(answer.status, 200);
			assert.isObject((answer.body.image as { portrait?: unknown }).portrait);
		}),
	);

	it.effect('answers 422 content_refused when the safety system refuses (REQ-756-2)', () =>
		Effect.gen(function* () {
			const answer = yield* post('panel-image', kidsPanel('mock-error:refused'));
			assert.strictEqual(answer.status, 422);
			assert.strictEqual(answer.body.code, 'content_refused');
		}),
	);
});

describe('POST /api/generate/comic web search (REQ-762-1)', () => {
	// Wraps the mock, so each text request is seen as the use case sent it.
	const asked: Array<unknown> = [];
	const recording = Layer.effect(
		AiGateway,
		Effect.gen(function* () {
			const mock = yield* AiGateway;
			return AiGateway.of({
				...mock,
				text: (request, credentials) => {
					asked.push(Reflect.get(request, 'webSearch'));
					return mock.text(request, credentials);
				},
			});
		}).pipe(Effect.provide(MockGatewayLive)),
	);
	const recorded = HttpRouter.toWebHandler(
		makeServer(recording).pipe(Layer.provide(HttpServer.layerServices)),
	).handler;
	const send = (body: Record<string, unknown>) =>
		Effect.promise(() =>
			recorded(
				new Request('http://localhost/api/generate/comic', {
					method: 'POST',
					headers: { 'content-type': 'application/json', ...AUTH },
					body: JSON.stringify(body),
				}),
			),
		);

	it.effect('asks for web search only when the input has a link', () =>
		Effect.gen(function* () {
			asked.length = 0;
			yield* send(comicRequest({ story: undefined, url: 'https://example.com/article' }));
			yield* send(comicRequest());
			assert.strictEqual(asked[0], true);
			assert.notStrictEqual(asked[1], true);
		}),
	);
});
