import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import { Schema, Struct } from 'effect';
import { CreateComicResultSchema } from '#lib/features/comics/contracts/create-comic.ts';
import { CreateCoverImageResultSchema } from '#lib/features/comics/contracts/create-cover-image.ts';
import { CreatePanelImageResultSchema } from '#lib/features/panels/contracts/create-panel-image.ts';
import { CreatePanelResultSchema } from '#lib/features/panels/contracts/create-panel.ts';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When } from '../../bdd';

const API_KEY = 'sk-test-generation-api-key';
const STORY = 'A lighthouse keeper discovers that the fog carries messages from the sea.';
const PANEL_COUNT = 5;
const KEY_COOKIE = 'tusch_openai_key';
const TEXT_MODEL_HEADER = 'x-openai-text-model';
const IMAGE_MODEL_HEADER = 'x-openai-image-model';
const models = { [TEXT_MODEL_HEADER]: 'text-model', [IMAGE_MODEL_HEADER]: 'image-model' };
/** What a script sends with every request: its key and its two models. */
const credentials = { authorization: `Bearer ${API_KEY}`, ...models };
// A key the AI would reject with 401, so a 400 shows no AI request was made.
const unusedKey = { authorization: `Bearer ${API_KEY}-mock-error:auth` };

const RESULT_SCHEMAS = {
	comic: CreateComicResultSchema,
	'cover-image': CreateCoverImageResultSchema,
	panel: CreatePanelResultSchema,
	'panel-image': CreatePanelImageResultSchema,
} as const;
type Endpoint = keyof typeof RESULT_SCHEMAS;

/** The last answer the script got, per scenario. */
const answers = new Map<string, APIResponse>();

const post = (
	request: APIRequestContext,
	endpoint: Endpoint,
	data: unknown,
	headers: Record<string, string> = credentials,
) => request.post(`/api/generate/${endpoint}`, { data, headers });

const decodeComic = (json: unknown) =>
	Schema.decodeUnknownSync(CreateComicResultSchema)(json).comic;

const characterPrompts = (comic: Comic) =>
	comic.characters.map((character) => Struct.omit(character, ['images']));

const panelPrompts = (comic: Comic) =>
	comic.panels.map((panel) => ({
		...Struct.omit(panel, ['image', 'imageCropIds', 'previousImage']),
		hasImage: panel.image !== undefined,
	}));

const coverPrompt = (comic: Comic) => ({
	id: comic.id,
	style: comic.style,
	characters: characterPrompts(comic),
	panels: panelPrompts(comic),
});

/** A valid body for each endpoint, built from `comic`, as a script would send it. */
function bodyFor(comic: Comic, endpoint: Endpoint): unknown {
	const [panel] = comic.panels;
	return {
		comic: { story: STORY, style: comic.style, panelCount: PANEL_COUNT },
		'cover-image': { comic: coverPrompt(comic), instructions: '' },
		panel: { comicId: comic.id, panels: panelPrompts(comic), index: 1 },
		'panel-image': panel
			? {
					panel: Struct.pick(panel, ['id', 'visualDescription', 'captions', 'dialogue']),
					comicId: comic.id,
					style: comic.style,
					characters: characterPrompts(comic),
					instructions: '',
				}
			: {},
	}[endpoint];
}

function endpointOf(name: string): Endpoint {
	expect(Object.keys(RESULT_SCHEMAS)).toContain(name);
	return name as Endpoint;
}

Given('a script made a comic through the generation API', async ({ request, ctx }) => {
	// A comic made the way a script would: through the API, not a bundled example.
	const response = await post(request, 'comic', {
		story: STORY,
		style: 'anime',
		panelCount: PANEL_COUNT,
	});
	expect(response.status()).toBe(200);
	ctx.comic = decodeComic(await response.json());
});

/** The headers each way of sending the request uses. */
function headersFor(how: string): Record<string, string> {
	const model = /^with the (text|image) model "([^"]*)"$/.exec(how);
	if (model) {
		const header = model[1] === 'text' ? TEXT_MODEL_HEADER : IMAGE_MODEL_HEADER;
		return { ...credentials, [header]: model[2] ?? '' };
	}
	const HEADERS: Record<string, Record<string, string>> = {
		'with its key and models': credentials,
		'with no Authorization header': models,
		'with a Basic Authorization header': { ...models, authorization: `Basic ${API_KEY}` },
		'with only a key cookie': { ...models, cookie: `${KEY_COOKIE}=${API_KEY}` },
		'with no model headers': unusedKey,
		'without the text model header': { ...unusedKey, [IMAGE_MODEL_HEADER]: 'image-model' },
		'without the image model header': { ...unusedKey, [TEXT_MODEL_HEADER]: 'text-model' },
	};
	const headers = HEADERS[how];
	expect(headers, how).toBeDefined();
	return headers ?? {};
}

When(
	/^it posts a valid body to "([^"]*)" (with .*|without the (?:text|image) model header)$/,
	async ({ request, ctx, $testInfo }, endpoint: string, how: string) => {
		const to = endpointOf(endpoint);
		answers.set(
			$testInfo.testId,
			await post(request, to, bodyFor(ctx.comic!, to), headersFor(how)),
		);
	},
);

When(
	/^it posts (a story with "[^"]*"|a cover with the instructions "[^"]*"|a body with neither url nor story|a story under 20 characters|a body that is not JSON) to "([^"]*)"$/,
	async ({ request, ctx, $testInfo }, what: string, endpoint: string) => {
		const to = endpointOf(endpoint);
		const marker = what.split('"')[1];
		let data: unknown;
		if (what.startsWith('a story with')) {
			data = { story: `${STORY} ${marker}`, style: 'anime', panelCount: PANEL_COUNT };
		} else if (what.startsWith('a cover')) {
			// The story never reaches an image request, so `no-image` goes in the cover's instructions.
			data = { comic: coverPrompt(ctx.comic!), instructions: marker };
		} else {
			data = {
				'a body with neither url nor story': `{"style":"anime","panelCount":${PANEL_COUNT}}`,
				'a story under 20 characters': '{"story":"too short","style":"anime"}',
				'a body that is not JSON': 'this is not json',
			}[what];
		}
		const headers =
			typeof data === 'string'
				? { ...credentials, 'content-type': 'application/json' }
				: credentials;
		answers.set($testInfo.testId, await post(request, to, data, headers));
	},
);

When(
	'it makes a comic with the custom style {string}, padded with spaces',
	async ({ request, $testInfo }, style: string) => {
		const body = {
			story: STORY,
			style: 'custom',
			panelCount: PANEL_COUNT,
			customStyle: `  ${style}   `,
		};
		answers.set($testInfo.testId, await post(request, 'comic', body));
	},
);

function answer(testId: string) {
	const response = answers.get(testId);
	expect(response, 'no request was sent').toBeDefined();
	return response!;
}

Then("it gets 200 and the endpoint's result as JSON", async ({ $testInfo }) => {
	const response = answer($testInfo.testId);
	expect(response.status()).toBe(200);
	const endpoint = endpointOf(new URL(response.url()).pathname.split('/').at(-1) ?? '');
	const json: unknown = await response.json();
	const result = Schema.decodeUnknownExit(RESULT_SCHEMAS[endpoint])(json);
	expect(result._tag, String(result)).toBe('Success');
	if (endpoint === 'comic') {
		const comic = decodeComic(json);
		expect(comic.panels.length).toBeGreaterThan(0);
		expect(comic.cover).toBeUndefined();
	}
});

/** Failure bodies are JSON with a readable message, never HTML or the key. */
Then(
	/^it gets (\d+)(?: "([^"]*)")? as JSON, (?:without the key(, with field errors)?|naming "([^"]*)")$/,
	async (
		{ $testInfo },
		status: string,
		code: string | undefined,
		fieldErrors: string | undefined,
		naming: string | undefined,
	) => {
		const response = answer($testInfo.testId);
		expect(response.status()).toBe(Number(status));
		expect(response.headers()['content-type']).toContain('application/json');
		const text = await response.text();
		expect(text).not.toContain(API_KEY);
		expect(text).not.toContain('Internal Error');
		const body = JSON.parse(text) as { code: string; message: string };
		expect(body.message).toBeTruthy();
		if (code) {
			expect(body.code).toBe(code);
		}
		if (fieldErrors) {
			expect(body).toHaveProperty('fieldErrors');
		}
		if (naming) {
			expect(body.message).toContain(naming);
		}
	},
);

Then("the new comic's custom style is {string}", async ({ $testInfo }, style: string) => {
	const response = answer($testInfo.testId);
	expect(response.status()).toBe(200);
	expect(decodeComic(await response.json()).customStyle).toBe(style);
});

// REQ-1075-2

When(
	'a script posts a valid body to "comic" with its key and models',
	async ({ request, $testInfo }) => {
		const body = { story: STORY, style: 'anime', panelCount: PANEL_COUNT };
		answers.set($testInfo.testId, await post(request, 'comic', body));
	},
);

Then('it gets 200 and a comic with no cover as JSON', async ({ $testInfo }) => {
	const response = answer($testInfo.testId);
	expect(response.status()).toBe(200);
	const comic = decodeComic(await response.json());
	expect(comic.panels.length).toBeGreaterThan(0);
	expect(comic.cover).toBeUndefined();
});

// An image request made with this image model fails (docs/rules/testing.md), so a comic
// made with it proves that none was asked.
Then('no image was asked of the AI', async ({ request }) => {
	const response = await post(
		request,
		'comic',
		{ story: STORY, style: 'anime', panelCount: PANEL_COUNT },
		{ ...credentials, [IMAGE_MODEL_HEADER]: 'mock-error:rate-limit' },
	);
	expect(response.status()).toBe(200);
	expect(decodeComic(await response.json()).cover).toBeUndefined();
});
