import {
	CreateComicResultSchema,
	PANEL_COUNT_DEFAULT,
} from '#lib/features/comics/contracts/createComic.ts';
import {
	CreateCoverImageResultSchema,
	toCoverPrompt,
} from '#lib/features/comics/contracts/createCoverImage.ts';
import {
	CreatePanelResultSchema,
	toCreatePanelValues,
} from '#lib/features/panels/contracts/createPanel.ts';
import {
	CreatePanelImageResultSchema,
	toCreatePanelImageValues,
} from '#lib/features/panels/contracts/createPanelImage.ts';
import type { Comic } from '#lib/types/index.ts';
import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { expect, test, type APIRequestContext } from '@playwright/test';
import type { z } from 'zod';
import { INVALID_TEXT, NO_IMAGE, NO_PANELS } from '../../../../tests/e2e/aiFailures';

const API_KEY = 'sk-test-generation-api-key';
const STORY = 'A lighthouse keeper discovers that the fog carries messages from the sea.';
const bearer = { authorization: `Bearer ${API_KEY}` };
const TEXT_MODEL_HEADER = 'x-openai-text-model';
const IMAGE_MODEL_HEADER = 'x-openai-image-model';
const models = { [TEXT_MODEL_HEADER]: 'text-model', [IMAGE_MODEL_HEADER]: 'image-model' };
/** What a script sends with every request: its key and its two models. */
const credentials = { ...bearer, ...models };

type Endpoint = 'comic' | 'cover-image' | 'panel' | 'panel-image';

const post = (
	request: APIRequestContext,
	endpoint: Endpoint,
	data: unknown,
	headers: Record<string, string> = credentials,
) => request.post(`/api/generate/${endpoint}`, { data, headers });

/** A comic made the way a script would: through the API, not a bundled example. */
async function generateComic(request: APIRequestContext): Promise<Comic> {
	const response = await post(request, 'comic', {
		story: STORY,
		style: 'anime',
		panelCount: PANEL_COUNT_DEFAULT,
	});
	expect(response.status()).toBe(200);
	return CreateComicResultSchema.parse(await response.json()).comic;
}

/** A valid body for each endpoint, built from `comic`. */
function bodiesFor(comic: Comic): Record<Endpoint, unknown> {
	return {
		comic: { story: STORY, style: comic.style, panelCount: PANEL_COUNT_DEFAULT },
		'cover-image': { comic: toCoverPrompt(comic), instructions: '' },
		panel: toCreatePanelValues(comic.id, comic.panels, 1),
		'panel-image': {
			...toCreatePanelImageValues(comic.id, comic.panels[0], comic.characters, comic.style),
			instructions: '',
			characterReferences: [],
		},
	};
}

const ENDPOINTS: Endpoint[] = ['comic', 'cover-image', 'panel', 'panel-image'];

const RESULT_SCHEMAS: Record<Exclude<Endpoint, 'comic'>, z.ZodType> = {
	'cover-image': CreateCoverImageResultSchema,
	panel: CreatePanelResultSchema,
	'panel-image': CreatePanelImageResultSchema,
};

/** Failure bodies are JSON with a readable message, never HTML or the key. */
async function expectJsonFailure(
	response: Awaited<ReturnType<typeof post>>,
	status: number,
	code?: string,
) {
	expect(response.status()).toBe(status);
	expect(response.headers()['content-type']).toContain('application/json');
	const text = await response.text();
	expect(text).not.toContain(API_KEY);
	expect(text).not.toContain('Internal Error');
	const body = JSON.parse(text) as { code: string; message: string };
	expect(body.message).toBeTruthy();
	if (code) {
		expect(body.code).toBe(code);
	}
	return body;
}

test.describe('generation API', () => {
	test(
		'creates a comic with panels and a cover from a story',
		{ tag: ['@REQ-71-1'] },
		async ({ request }) => {
			const comic = await generateComic(request);
			expect(comic.panels.length).toBeGreaterThan(0);
			expect(comic.cover).toBeDefined();
		},
	);

	for (const endpoint of ['cover-image', 'panel', 'panel-image'] as const) {
		test(
			`/api/generate/${endpoint} returns its result for a generated comic`,
			{ tag: ['@REQ-71-1'] },
			async ({ request }) => {
				const comic = await generateComic(request);
				const response = await post(request, endpoint, bodiesFor(comic)[endpoint]);
				expect(response.status()).toBe(200);
				expect(RESULT_SCHEMAS[endpoint].safeParse(await response.json()).success).toBe(true);
			},
		);
	}

	test.describe('without a bearer key', () => {
		const MISSING_KEY_CASES: { name: string; headers: Record<string, string> }[] = [
			{ name: 'no Authorization header', headers: {} },
			{ name: 'a non-Bearer Authorization header', headers: { authorization: `Basic ${API_KEY}` } },
			{ name: 'only a key cookie', headers: { cookie: `${KEY_COOKIE_NAME}=${API_KEY}` } },
		];

		for (const endpoint of ENDPOINTS) {
			for (const { name, headers } of MISSING_KEY_CASES) {
				test(
					`/api/generate/${endpoint} rejects ${name}`,
					{ tag: ['@REQ-71-2'] },
					async ({ request }) => {
						const comic = await generateComic(request);
						const response = await post(request, endpoint, bodiesFor(comic)[endpoint], headers);
						await expectJsonFailure(response, 401, 'provider_auth');
					},
				);
			}
		}
	});

	test.describe('models', () => {
		// The key would fail the AI request with 401, so a 400 shows that none was made.
		const unusedKey = { authorization: `Bearer ${API_KEY}-mock-error:auth` };
		const MISSING_MODEL_CASES: { name: string; headers: Record<string, string> }[] = [
			{ name: 'no models', headers: {} },
			{ name: 'no text model', headers: { [IMAGE_MODEL_HEADER]: 'image-model' } },
			{ name: 'no image model', headers: { [TEXT_MODEL_HEADER]: 'text-model' } },
		];

		for (const endpoint of ENDPOINTS) {
			for (const { name, headers } of MISSING_MODEL_CASES) {
				test(
					`/api/generate/${endpoint} rejects a request with ${name}`,
					{ tag: ['@REQ-358-1', '@REQ-71-3'] },
					async ({ request }) => {
						const comic = await generateComic(request);
						const response = await post(request, endpoint, bodiesFor(comic)[endpoint], {
							...unusedKey,
							...headers,
						});
						const body = await expectJsonFailure(response, 400, 'invalid_input');
						expect(body.message).toContain('X-OpenAI-Text-Model');
					},
				);
			}
		}

		// The mock fails a request whose model carries a marker, so a 429 shows the model arrived.
		const FORWARDED_MODELS: { header: string; endpoints: Endpoint[] }[] = [
			{ header: TEXT_MODEL_HEADER, endpoints: ENDPOINTS },
			{ header: IMAGE_MODEL_HEADER, endpoints: ['cover-image', 'panel-image'] },
		];

		for (const { header, endpoints } of FORWARDED_MODELS) {
			for (const endpoint of endpoints) {
				test(
					`/api/generate/${endpoint} sends the ${header} model to the AI`,
					{ tag: ['@REQ-358-1'] },
					async ({ request }) => {
						const comic = await generateComic(request);
						const response = await post(request, endpoint, bodiesFor(comic)[endpoint], {
							...credentials,
							[header]: 'mock-error:rate-limit',
						});
						await expectJsonFailure(response, 429, 'rate_limited');
					},
				);
			}
		}
	});

	test.describe('provider failures', () => {
		// Creating a comic only sends the story to the text model, so `no-image` must reach an
		// image request: the cover endpoint, with the marker in the instructions.
		const storyBody = (marker: string) => ({
			story: `${STORY} ${marker}`,
			style: 'anime',
			panelCount: PANEL_COUNT_DEFAULT,
		});
		const PROVIDER_FAILURES: {
			marker: string;
			status: number;
			code?: string;
			endpoint: Endpoint;
			body: (comic: Comic, marker: string) => unknown;
		}[] = [
			{
				marker: 'mock-error:auth',
				status: 401,
				code: 'provider_auth',
				endpoint: 'comic',
				body: (_comic, marker) => storyBody(marker),
			},
			{
				marker: 'mock-error:rate-limit',
				status: 429,
				code: 'rate_limited',
				endpoint: 'comic',
				body: (_comic, marker) => storyBody(marker),
			},
			{
				marker: 'mock-error:upstream',
				status: 502,
				endpoint: 'comic',
				body: (_comic, marker) => storyBody(marker),
			},
			{
				marker: INVALID_TEXT,
				status: 502,
				code: 'invalid_ai_response',
				endpoint: 'comic',
				body: (_comic, marker) => storyBody(marker),
			},
			{
				marker: NO_IMAGE,
				status: 502,
				code: 'ai_no_image',
				endpoint: 'cover-image',
				body: (comic, marker) => ({ comic: toCoverPrompt(comic), instructions: marker }),
			},
		];

		for (const { marker, status, code, endpoint, body } of PROVIDER_FAILURES) {
			test(
				`${marker} returns JSON ${status} from /api/generate/${endpoint}`,
				{ tag: ['@REQ-71-2', '@REQ-71-3', '@REQ-029'] },
				async ({ request }) => {
					const comic = await generateComic(request);
					const response = await post(request, endpoint, body(comic, marker));
					await expectJsonFailure(response, status, code);
				},
			);
		}

		test(
			'a comic response with no panels returns JSON 502 invalid_ai_response',
			{ tag: ['@REQ-373-1'] },
			async ({ request }) => {
				const response = await post(request, 'comic', storyBody(NO_PANELS));
				await expectJsonFailure(response, 502, 'invalid_ai_response');
			},
		);
	});

	test.describe('invalid input', () => {
		const INVALID_BODIES = [
			{
				name: 'neither url nor story',
				data: `{"style":"anime","panelCount":${PANEL_COUNT_DEFAULT}}`,
				fieldErrors: true,
			},
			{
				name: 'a story under 20 characters',
				data: '{"story":"too short","style":"anime"}',
				fieldErrors: true,
			},
			{ name: 'a body that is not JSON', data: 'this is not json', fieldErrors: false },
		];

		for (const { name, data, fieldErrors } of INVALID_BODIES) {
			test(`rejects ${name} with 400`, { tag: ['@REQ-71-3'] }, async ({ request }) => {
				const response = await request.post('/api/generate/comic', {
					headers: { ...credentials, 'content-type': 'application/json' },
					data,
				});
				const body = await expectJsonFailure(response, 400, 'invalid_input');
				if (fieldErrors) {
					expect(body).toHaveProperty('fieldErrors');
				}
			});
		}
	});

	test.describe('custom style', () => {
		const CUSTOM_BODY = { story: STORY, style: 'custom', panelCount: PANEL_COUNT_DEFAULT };

		test(
			'rejects a description under 10 characters after trimming with 400',
			{ tag: ['@REQ-343-1', '@REQ-97-2'] },
			async ({ request }) => {
				const response = await post(request, 'comic', {
					...CUSTOM_BODY,
					customStyle: '123456789   ',
				});
				await expectJsonFailure(response, 400, 'invalid_input');
			},
		);

		test(
			'returns the trimmed description on the comic',
			{ tag: ['@REQ-343-1'] },
			async ({ request }) => {
				const customStyle = 'Soft watercolour washes';
				const response = await post(request, 'comic', {
					...CUSTOM_BODY,
					customStyle: `  ${customStyle}  `,
				});
				expect(response.status()).toBe(200);
				expect(CreateComicResultSchema.parse(await response.json()).comic.customStyle).toBe(
					customStyle,
				);
			},
		);
	});
});
