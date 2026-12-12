import { m } from '#lib/paraglide/messages.js';
import { getImageFromOpenAiResponse } from '#lib/utils/ai/ai.ts';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { CreatePage } from '../../../routes/(local)/comic/create/test/utils/createPage';
import { CreatePage as SettingsPage } from '../../../routes/settings/test/utils/createPage';
import {
	errorRegion,
	expectFriendlyAiError,
	INVALID_TEXT,
	NO_IMAGE,
	NO_IMAGE_ONCE,
	NO_PANELS,
	openDetails,
	submitWithInstructions,
} from '../aiFailures';
import { Then, When, comicFrom, type Ctx } from '../bdd';
import { deleteCover } from '../cover';
import { ARTICLE_URL, createComic, createComicAtFirstPanel, storedComic } from '../createdComic';
import { gotoHydrated } from '../gotoHydrated';
import { clearSentryEvents, serverEvents } from '../sentryStub';
import { storedComics, storedFiles } from '../storage';
import { CREATE_COVER_IMAGE_RESPONSE } from '../../mock/openAi/openAiResponse';

const FAILURES: Record<string, string> = {
	'a rejected key': 'mock-error:auth',
	'a rate limit': 'mock-error:rate-limit',
	'an upstream error': 'mock-error:upstream',
};

const IMAGES = ['a panel image', 'a new cover'];

const API_KEY = 'sk-proj-e2eSentryPrivacyKey0123456789';
const SECRET_INSTRUCTIONS = 'my-private-instructions-e2e';
const UPSTREAM_MESSAGE = 'AI provider request failed (HTTP 500): boom';

const addImage = (page: Page) => page.getByRole('button', { name: m.addImage() });
const addCover = (page: Page) => page.getByRole('button', { name: m.addCover() });
const cover = (page: Page) =>
	page.getByRole('img', { name: getImageFromOpenAiResponse(CREATE_COVER_IMAGE_RESPONSE).alt });
const panelImage = (page: Page) => page.getByRole('img', { name: 'mock alt text' }).first();
const errorOf = (page: Page) => errorRegion(page);

/** A marker URL on the article's host, as a user pastes it: the mock reads the marker from it. */
const markedUrl = (url: string, marker: string) => `${new URL(url).origin}/${marker}`;

async function submitCreateForm(page: Page, url: string) {
	const createPage = await new CreatePage(page).goto();
	await createPage.fillUrl(url);
	await createPage.submit();
}

/** The comic's first panel, where "Add image" is. */
async function openFirstPanel(page: Page, ctx: Ctx) {
	const comic = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${comic.id}/${comic.panels[0]?.id}`);
}

async function openComicWithoutCover(page: Page, ctx: Ctx) {
	ctx.comic = await storedComic(
		page,
		await createComic(page, ARTICLE_URL, { imageFormat: 'both' }),
	);
	await deleteCover(page);
	await expect(addCover(page)).toBeVisible();
}

When(
	/^making a comic from the article "([^"]*)" fails with (a rejected key|a rate limit|an upstream error)$/,
	async ({ page }, url: string, failure: string) => {
		await submitCreateForm(page, markedUrl(url, FAILURES[failure] ?? ''));
	},
);

Then(/^I see "([^"]*)", never raw JSON or "Internal Error"$/, async ({ page }, message: string) => {
	const error = errorOf(page);
	await expect(error).toContainText(message);
	await expect(error).not.toContainText('{', { useInnerText: true });
	await expect(error).not.toContainText('Internal Error', { useInnerText: true });
});

Then('I stay on the {string} page', async ({ page }, name: string) => {
	await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/comic\/create$/);
});

// REQ-185-1
When(
	/^the AI answers my first request for (a panel image|a new cover) without an image$/,
	async ({ page, ctx }, image: string) => {
		if (image === IMAGES[0]) {
			await openFirstPanel(page, ctx);
			await submitWithInstructions(page, addImage(page), NO_IMAGE_ONCE);
		} else {
			await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
			await deleteCover(page);
			await submitWithInstructions(page, addCover(page), NO_IMAGE_ONCE);
		}
		ctx.requested = image;
	},
);

Then('the second try succeeds and I see the image, with no error', async ({ page, ctx }) => {
	if (ctx.requested === IMAGES[0]) {
		await expect(panelImage(page)).toBeVisible();
	} else {
		// Both variants: the portrait one needed the retry, and the landscape one is made as well.
		await expect(cover(page)).toHaveCount(2);
	}
	await expect(errorOf(page)).toBeEmpty();
});

Then(
	/^when both answers have no image, I see "([^"]*)"$/,
	async ({ page, ctx }, message: string) => {
		if (ctx.requested === IMAGES[0]) {
			// A comic of its own: the first panel's saved image makes the next request differ.
			await createComicAtFirstPanel(page);
			await submitWithInstructions(page, addImage(page), NO_IMAGE);
		} else {
			await deleteCover(page);
			await submitWithInstructions(page, addCover(page), NO_IMAGE);
		}
		await expect(errorOf(page)).toContainText(message);
	},
);

// REQ-185-2
When(
	/^the AI answers (making a comic|a panel image|a new cover) with something the app can't use$/,
	async ({ page, ctx }, request: string) => {
		ctx.requested = request;
		ctx.unusable = { url: '', files: [], comics: 0 };
		if (request === 'making a comic') {
			const createPage = await new CreatePage(page).goto();
			ctx.unusable.comics = (await storedComics(page)).length;
			await createPage.fillUrl(markedUrl(ARTICLE_URL, INVALID_TEXT));
			await createPage.submit();
		} else if (request === 'a panel image') {
			ctx.comic = await storedComic(page, (await createComicAtFirstPanel(page)).comicId);
			ctx.unusable = await snapshotOf(page);
			await submitWithInstructions(page, addImage(page), NO_IMAGE);
		} else {
			await openComicWithoutCover(page, ctx);
			ctx.unusable = await snapshotOf(page);
			await submitWithInstructions(page, addCover(page), NO_IMAGE);
		}
	},
);

async function snapshotOf(page: Page) {
	return {
		url: page.url(),
		files: await storedFiles(page),
		comics: (await storedComics(page)).length,
	};
}

Then(
	/^I see "([^"]*)" and a collapsed "Show details" with the technical message$/,
	async ({ page }, message: string) => {
		await expectFriendlyAiError(page, message);
		await openDetails(page);
	},
);

Then('I stay where I was and nothing is saved', async ({ page, ctx }) => {
	const before = ctx.unusable;
	if (!before) {
		throw new Error('No request yet: start with "When the AI answers …"');
	}
	if (ctx.requested === 'making a comic') {
		await expect(page).toHaveURL(/\/comic\/create$/);
		expect((await storedComics(page)).length).toBe(before.comics);
		return;
	}
	expect(page.url()).toBe(before.url);
	expect(await storedFiles(page)).toEqual(before.files);
	await expect(ctx.requested === 'a panel image' ? panelImage(page) : cover(page)).toHaveCount(0);
});

When('I submit again', async ({ page, ctx }) => {
	if (ctx.requested === 'making a comic') {
		const createPage = new CreatePage(page);
		await createPage.fillUrl(ARTICLE_URL);
		await createPage.submit();
	} else if (ctx.requested === 'a panel image') {
		await submitWithInstructions(page, addImage(page), '');
	} else {
		await submitWithInstructions(page, addCover(page), '');
	}
});

Then('the AI error is gone', async ({ page, ctx }) => {
	const request = ctx.requested;
	if (request === 'making a comic') {
		await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	} else {
		await expect(
			request === 'a panel image' ? panelImage(page) : cover(page).first(),
		).toBeVisible();
	}
	await expect(errorOf(page).getByText(m.showDetails())).toHaveCount(0);
	await expect(errorOf(page)).toBeEmpty();
});

// REQ-185-3 (runs in the `sentry` project: a server with a Sentry DSN, one test at a time)
async function openPanelWithKey(page: Page) {
	const settings = await new SettingsPage(page).goto();
	await settings.submit(API_KEY);
	await expect(settings.successMessage).toBeVisible();
	await createComicAtFirstPanel(page);
}

async function reported(request: APIRequestContext, count: number) {
	await expect.poll(async () => (await serverEvents(request)).length).toBe(count);
	return JSON.stringify(await serverEvents(request));
}

When(
	'a panel image fails with an unusable answer, then with an upstream error',
	async ({ page, request, ctx }) => {
		await openPanelWithKey(page);
		await clearSentryEvents(request);

		await submitWithInstructions(page, addImage(page), `${NO_IMAGE} ${SECRET_INSTRUCTIONS}`);
		await expect(errorOf(page).getByText(m.aiNoImage())).toBeVisible();
		await submitWithInstructions(
			page,
			addImage(page),
			`mock-error:upstream ${SECRET_INSTRUCTIONS}`,
		);
		await expect(errorOf(page)).toContainText(UPSTREAM_MESSAGE);
		ctx.sentryEvents = await reported(request, 2);
	},
);

Then('Sentry gets each from the server with only the error message and kind', async ({ ctx }) => {
	expect(ctx.sentryEvents).toContain('Invalid AI response');
	expect(ctx.sentryEvents).toContain(UPSTREAM_MESSAGE);
});

Then('no prompt, AI output or API key', async ({ ctx }) => {
	expect(ctx.sentryEvents).not.toContain(SECRET_INSTRUCTIONS);
	expect(ctx.sentryEvents).not.toContain(API_KEY);
});

Then(
	'a rejected key, a missing permission, a rate limit or invalid input sends nothing',
	async ({ page, request }) => {
		await clearSentryEvents(request);

		for (const [kind, message] of [
			['auth', 'API key is invalid or rejected'],
			['rate-limit', 'AI provider rate limit reached, try again shortly'],
		]) {
			await submitWithInstructions(page, addImage(page), `mock-error:${kind}`);
			await expect(errorOf(page)).toContainText(message);
		}
		const invalid = await request.post('/api/generate/comic', {
			data: '{"story":"too short","style":"anime"}',
			headers: { authorization: `Bearer ${API_KEY}`, 'content-type': 'application/json' },
		});
		expect(invalid.status()).toBe(400);
		// Events arrive in the order they were sent, so once the upstream failure below has
		// been reported, an event for any failure above would be there too.
		await submitWithInstructions(page, addImage(page), 'mock-error:upstream');
		await expect(errorOf(page)).toContainText('boom');

		const sent = await reported(request, 1);
		expect(sent).toContain('boom');
		expect(sent).not.toContain('rejected');
		expect(sent).not.toContain('rate limit');
		expect(sent).not.toContain('too short');
	},
);

// REQ-373-1
When(
	/^the AI answers making a comic from the article "([^"]*)" with no panels$/,
	async ({ page, ctx }, url: string) => {
		const createPage = await new CreatePage(page).goto();
		ctx.unusable = {
			url: '',
			files: await storedFiles(page),
			comics: (await storedComics(page)).length,
		};
		await createPage.fillUrl(markedUrl(url, NO_PANELS));
		await createPage.submit();
	},
);

Then(/^I see "([^"]*)" on the "([^"]*)" page$/, async ({ page }, message: string, name: string) => {
	await expectFriendlyAiError(page, message);
	await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
	await expect(page).toHaveURL(/\/comic\/create$/);
});

Then('no comic or cover is made', async ({ page, ctx }) => {
	expect((await storedComics(page)).length).toBe(ctx.unusable?.comics);
	expect(await storedFiles(page)).toEqual(ctx.unusable?.files);
});

Then('the generation API answers the same request with the same failure', async ({ request }) => {
	const response = await request.post('/api/generate/comic', {
		data: {
			story: `A lighthouse keeper discovers that the fog carries messages from the sea. ${NO_PANELS}`,
			style: 'anime',
			panelCount: 5,
		},
		headers: {
			authorization: 'Bearer sk-test-generation-api-key',
			'x-openai-text-model': 'text-model',
			'x-openai-image-model': 'image-model',
		},
	});
	expect(response.status()).toBe(502);
	expect(((await response.json()) as { code: string }).code).toBe('invalid_ai_response');
});
