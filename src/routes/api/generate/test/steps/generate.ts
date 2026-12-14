import { CreateComicResultSchema } from '#lib/features/comics/contracts/createComic.ts';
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
import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import type { z } from 'zod';
import { comicFrom, Given, Then, When } from '../../../../../tests/e2e/bdd';

const API_KEY = 'sk-test-generation-api-key';
const STORY = 'A lighthouse keeper discovers that the fog carries messages from the sea.';
const PANEL_COUNT = 5;
const bearer = { authorization: `Bearer ${API_KEY}` };
const TEXT_MODEL_HEADER = 'x-openai-text-model';
const IMAGE_MODEL_HEADER = 'x-openai-image-model';
const models = { [TEXT_MODEL_HEADER]: 'text-model', [IMAGE_MODEL_HEADER]: 'image-model' };
/** What a script sends with every request: its key and its two models. */
const credentials = { ...bearer, ...models };
// A key the AI would reject with 401, so a 400 shows no AI request was made.
const unusedKey = { authorization: `Bearer ${API_KEY}-mock-error:auth` };

type Endpoint = 'comic' | 'cover-image' | 'panel' | 'panel-image';
const ENDPOINTS: readonly string[] = ['comic', 'cover-image', 'panel', 'panel-image'];

/** The last answer the script got, per scenario. */
const answers = new Map<string, APIResponse>();

const post = (
	request: APIRequestContext,
	endpoint: Endpoint,
	data: unknown,
	headers: Record<string, string> = credentials,
) => request.post(`/api/generate/${endpoint}`, { data, headers });

/** A valid body for each endpoint, built from `comic`. */
function bodyFor(comic: Comic, endpoint: Endpoint): unknown {
	const [panel] = comic.panels;
	return {
		comic: { story: STORY, style: comic.style, panelCount: PANEL_COUNT },
		'cover-image': { comic: toCoverPrompt(comic), instructions: '' },
		panel: toCreatePanelValues(comic.id, comic.panels, 1),
		'panel-image': panel
			? {
					...toCreatePanelImageValues(comic.id, panel, comic.characters, comic.style),
					instructions: '',
					characterReferences: [],
				}
			: {},
	}[endpoint];
}

const RESULT_SCHEMAS: Record<Endpoint, z.ZodType> = {
	comic: CreateComicResultSchema,
	'cover-image': CreateCoverImageResultSchema,
	panel: CreatePanelResultSchema,
	'panel-image': CreatePanelImageResultSchema,
};

function endpointOf(name: string): Endpoint {
	expect(ENDPOINTS).toContain(name);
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
	ctx.comic = CreateComicResultSchema.parse(await response.json()).comic;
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
		'with only a key cookie': { ...models, cookie: `${KEY_COOKIE_NAME}=${API_KEY}` },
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
			await post(request, to, bodyFor(comicFrom(ctx), to), headersFor(how)),
		);
	},
);

const storyWith = (marker: string) => ({
	story: `${STORY} ${marker}`,
	style: 'anime',
	panelCount: PANEL_COUNT,
});

When(
	/^it posts (a story with "[^"]*"|a cover with the instructions "[^"]*"|a body with neither url nor story|a story under 20 characters|a body that is not JSON) to "([^"]*)"$/,
	async ({ request, ctx, $testInfo }, what: string, endpoint: string) => {
		const to = endpointOf(endpoint);
		const marker = what.split('"')[1];
		const storyMarker = what.startsWith('a story with') ? marker : undefined;
		const coverMarker = what.startsWith('a cover') ? marker : undefined;
		let data: unknown;
		if (storyMarker) {
			data = storyWith(storyMarker);
		} else if (coverMarker) {
			// Creating a comic only reaches the text model, so `no-image` needs an image request.
			data = { comic: toCoverPrompt(comicFrom(ctx)), instructions: coverMarker };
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

async function answer(testId: string) {
	const response = answers.get(testId);
	expect(response, 'no request was sent').toBeDefined();
	return response as APIResponse;
}

Then("it gets 200 and the endpoint's result as JSON", async ({ $testInfo }) => {
	const response = await answer($testInfo.testId);
	expect(response.status()).toBe(200);
	const endpoint = new URL(response.url()).pathname.split('/').at(-1) as Endpoint;
	const result = RESULT_SCHEMAS[endpoint].safeParse(await response.json());
	expect(result.success, JSON.stringify(result.error)).toBe(true);
	if (endpoint === 'comic') {
		const { comic } = CreateComicResultSchema.parse(await response.json());
		expect(comic.panels.length).toBeGreaterThan(0);
		expect(comic.cover).toBeDefined();
	}
});

/** Failure bodies are JSON with a readable message, never HTML or the key. */
Then(
	/^it gets (\d+)(?: "([^"]*)")? as JSON, (?:without the key(, with field errors)?|naming "([^"]*)")$/,
	async (
		{ $testInfo },
		status: number,
		code: string | undefined,
		fieldErrors: string | undefined,
		naming: string | undefined,
	) => {
		const response = await answer($testInfo.testId);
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
	const response = await answer($testInfo.testId);
	expect(response.status()).toBe(200);
	expect(CreateComicResultSchema.parse(await response.json()).comic.customStyle).toBe(style);
});
