import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { holdRequest } from '../../../../../../tests/e2e/holdRequest';
import {
	formatNamed,
	IMAGE_FORMATS,
	imageFormatSelect,
	selectedImageFormat,
} from '../../../../../../tests/e2e/imageFormat';
import { activate, chooseRadio } from '../../../../../../tests/e2e/keyboard';
import { storedComics } from '../../../../../../tests/e2e/storage';
import { startChoice, titleField } from '../../../../../../tests/e2e/writtenComic';
import { LandingPage } from '../../../../test/utils/landingPage';
import { CreatePage } from '../utils/createPage';

const ARTICLE_COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const STORY = 'A lighthouse keeper finds a message in a bottle.\nIt leads her to a hidden cove.';
// The mock gateway fails any request whose prompt holds this marker (docs/rules/testing.md).
const UPSTREAM_FAILURE = 'mock-error:upstream';
const CREATE_COMIC_REQUEST = /\?\/create-comic/;
const CREATE_PANEL_IMAGE_REQUEST = /\?\/create-panel-image/;

const creatingDialog = (page: Page) => page.getByRole('dialog', { name: m.creatingComicTitle() });
const quickStripRadio = (page: Page) =>
	startChoice(page).getByRole('radio', { name: m.createComicQuickStrip(), exact: true });

/** Open the create page and choose "Quick strip", as a user does. */
async function chooseQuickStrip(page: Page) {
	const createPage = await new CreatePage(page).goto();
	// Fail here, clearly, when the choice is missing, instead of tabbing 80 times.
	await expect(startChoice(page)).toBeVisible();
	await chooseRadio(page, startChoice(page), m.createComicQuickStrip());
	await expect(quickStripRadio(page)).toBeChecked();
	return createPage;
}

/** Fill the quick form from an article or a story, in the given style, without pressing the button. */
async function fillQuickStrip(
	page: Page,
	{ url, story, style }: { url?: string; story?: string; style?: string },
) {
	const createPage = await chooseQuickStrip(page);
	if (url !== undefined) {
		await createPage.fillUrl(url);
	}
	if (story !== undefined) {
		await createPage.pasteStory(story);
	}
	if (style !== undefined) {
		await createPage.chooseStyle(style);
	}
	return createPage;
}

/** Make a quick strip and return it as stored, once every panel image has been saved. */
async function makeQuickStrip(
	page: Page,
	source: { url?: string; story?: string; style?: string },
) {
	const createPage = await fillQuickStrip(page, source);
	await createPage.submit();
	await expect(page).toHaveURL(ARTICLE_COMIC_URL);
	const id = page.url().split('/').at(-1) ?? '';
	await expect
		.poll(async () => (await storedComic(page, id)).panels.every((panel) => panel.image))
		.toBe(true);
	return storedComic(page, id);
}

When('I open the "Create New Comic" page and choose "Quick strip"', async ({ page }) => {
	await chooseQuickStrip(page);
});

Then(
	'the form shows "Source URL \\(optional\\)", "Your story \\(optional\\)" and the comic style, with "Newspaper strip" chosen',
	async ({ page }) => {
		const createPage = new CreatePage(page);
		await expect(createPage.urlInput).toBeVisible();
		await expect(createPage.storyInput).toBeVisible();
		await expect(createPage.styleRadio(m.styleNewspaperStrip())).toBeChecked();
		await expect(page.getByText(m.createComicQuickStripHint())).toBeVisible();
		// The other choices stay beside it, named and explained.
		await expect(
			startChoice(page).getByRole('radio', { name: m.createComicFromSource() }),
		).not.toBeChecked();
		await expect(
			startChoice(page).getByRole('radio', { name: m.createComicWriteYourself() }),
		).not.toBeChecked();
	},
);

Then('it has no title, instructions, number of panels or image format field', async ({ page }) => {
	const createPage = new CreatePage(page);
	await expect(titleField(page)).toHaveCount(0);
	await expect(createPage.instructionsInput).toHaveCount(0);
	await expect(createPage.panelCountInput).toHaveCount(0);
	await expect(imageFormatSelect(page)).toHaveCount(0);
});

Then('it ends with "Needs an OpenAI key" and "Create comic"', async ({ page }) => {
	const createPage = new CreatePage(page);
	const note = page.getByText(m.createComicNeedsKey(), { exact: true });
	await expect(note).toBeVisible();
	await expect(createPage.submitButton).toBeVisible();
	const style = await createPage.styleRadio(m.styleNewspaperStrip()).boundingBox();
	const noteBox = await note.boundingBox();
	const submit = await createPage.submitButton.boundingBox();
	expect(style && noteBox && noteBox.y > style.y).toBe(true);
	expect(noteBox && submit && submit.y > noteBox.y).toBe(true);
});

When('I make a quick strip from the article {string}', async ({ page, ctx }, url: string) => {
	const createPage = await fillQuickStrip(page, { url });
	const release = await holdRequest(page, CREATE_COMIC_REQUEST);
	await createPage.submit();
	await expect(creatingDialog(page)).toBeVisible();
	release();
	await expect(page).toHaveURL(ARTICLE_COMIC_URL);
	const id = page.url().split('/').at(-1) ?? '';
	await expect
		.poll(async () => (await storedComic(page, id)).panels.every((panel) => panel.image))
		.toBe(true);
	ctx.comic = await storedComic(page, id);
});

Then('the "Creating comic…" dialog shows until its comic page opens', async ({ page }) => {
	await expect(creatingDialog(page)).toBeHidden();
	await expect(page).toHaveURL(ARTICLE_COMIC_URL);
});

Then(
	'the comic page shows a title, characters and 3 or 4 panels, each with a portrait image and no landscape image',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		await expect(page.getByRole('heading', { name: comic.title, exact: true })).toBeVisible();
		expect(comic.title).not.toBe('');
		expect(comic.characters.length).toBeGreaterThan(0);
		expect([3, 4]).toContain(comic.panels.length);
		for (const panel of comic.panels) {
			expect(panel.image?.portrait).toBeDefined();
			expect(panel.image?.landscape).toBeUndefined();
		}
	},
);

Then('it has no cover image', async ({ ctx }) => {
	expect(comicFrom(ctx).cover).toBeUndefined();
});

Then('my library lists it', async ({ page, ctx }) => {
	await gotoHydrated(page, '/');
	await expect(new LandingPage(page).readLink(comicFrom(ctx).title)).toBeVisible();
});

When(
	'I make a quick strip in the {string} style from a story',
	async ({ page, ctx }, style: string) => {
		ctx.comic = await makeQuickStrip(page, { story: STORY, style });
	},
);

Then(
	'its "Comic settings" show the {string} style and the {string} image format',
	async ({ page, ctx }, style: string, format: string) => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		await expect(page.getByRole('heading', { name: m.comicSettings(), exact: true })).toBeVisible();
		await expect(page.locator('dt', { hasText: m.comicStyle() }).locator('+ dd')).toHaveText(
			new RegExp(String.raw`^\s*${style}`),
		);
		// The scenario says "Portrait"; the choice reads "Portrait only".
		await expect
			.poll(() => selectedImageFormat(page))
			.toBe(IMAGE_FORMATS[formatNamed(`${format} only`)]());
	},
);

When(
	"I make a quick strip from a story and one panel's image can't be made",
	async ({ page, ctx }) => {
		// A test-only hook: the second panel's image request fails, the others go through.
		let requests = 0;
		ctx.failedPanelRequests = 0;
		await page.route(CREATE_PANEL_IMAGE_REQUEST, async (route) => {
			requests += 1;
			if (requests === 2) {
				ctx.failedPanelRequests = (ctx.failedPanelRequests ?? 0) + 1;
				await route.abort('failed');
				return;
			}
			await route.continue();
		});
		const createPage = await fillQuickStrip(page, { story: STORY });
		await createPage.submit();
		await expect(page).toHaveURL(ARTICLE_COMIC_URL);
		const id = page.url().split('/').at(-1) ?? '';
		// Every other panel's image still arrives; only the failed one stays without.
		await expect
			.poll(async () => (await storedComic(page, id)).panels.filter((panel) => panel.image).length)
			.toBeGreaterThanOrEqual(2);
		ctx.comic = await storedComic(page, id);
	},
);

Then(
	'its comic page opens with every panel, and that panel has no image',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		expect(ctx.failedPanelRequests).toBe(1);
		expect([3, 4]).toContain(comic.panels.length);
		expect(comic.panels.filter((panel) => !panel.image)).toHaveLength(1);
		// The notice is on the page the strip opens; the next step's "I see" names its text.
		await expect(page.getByText(m.quickStripImagesFailed(), { exact: true })).toBeVisible();
		await expect(page).toHaveURL(ARTICLE_COMIC_URL);
	},
);

When('I make a quick strip from a story and the AI fails', async ({ page, ctx }) => {
	const createPage = await fillQuickStrip(page, {
		story: `${STORY} ${UPSTREAM_FAILURE}`,
		style: m.styleNoir(),
	});
	ctx.comicsBefore = (await storedComics(page)).length;
	await createPage.submit();
});

Then(
	'I see the error, no comic is made, and the form still has "Quick strip", my story and my style',
	async ({ page, ctx }) => {
		const createPage = new CreatePage(page);
		const failed = page.getByRole('dialog', { name: m.generationFailedComicTitle() });
		await expect(failed).toBeVisible();
		await activate(page, failed.getByRole('button', { name: m.closeDialog(), exact: true }));
		await expect(failed).toBeHidden();
		await expect(page).toHaveURL(/\/comic\/create$/);
		expect((await storedComics(page)).length).toBe(ctx.comicsBefore);
		await expect(quickStripRadio(page)).toBeChecked();
		await expect(createPage.storyInput).toHaveValue(new RegExp(UPSTREAM_FAILURE));
		await expect(createPage.styleRadio(m.styleNoir())).toBeChecked();
	},
);
