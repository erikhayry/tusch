import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../tests/e2e/bdd';
import { STYLE_CARDS } from '../../../../../../tests/e2e/comicStyles';
import { createComic, storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { formatNamed, selectedImageFormat } from '../../../../../../tests/e2e/imageFormat';
import { storedComics } from '../../../../../../tests/e2e/storage';
import { activate, chooseRadio } from '../../../../../../tests/e2e/keyboard';
import { describe } from '../../../[id]/[panel]/test/utils/characterLook';
import { CreatePage } from '../utils/createPage';

const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const STORY = 'A lighthouse keeper finds a message in a bottle.\nIt leads her to a hidden cove.';
const CREATE_COMIC_REQUEST = /\?\/create-comic/;

const newLink = (page: Page) =>
	page.getByRole('link', { name: m.newComicWithCharacters(), exact: true });
const storyKind = (page: Page) => page.getByRole('radiogroup', { name: m.createComicStoryKind() });
const styleId = (name: string) => STYLE_CARDS().find((style) => style.name === name)?.id;

/** Open the earlier comic's page and follow its "new comic" link, as a user does. */
async function startFrom(page: Page, ctx: Ctx) {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	// Fail here, clearly, when the link is missing, instead of tabbing 80 times.
	await expect(newLink(page)).toBeVisible();
	await activate(page, newLink(page));
	await expect(page).toHaveURL(/\/comic\/create/);
	await expect(new CreatePage(page).heading).toBeVisible();
	return new CreatePage(page);
}

/** Remember the create-comic request a step sends, to see what the AI was given. */
function captureCreateRequest(page: Page, ctx: Ctx) {
	page.on('request', (request) => {
		if (request.method() === 'POST' && CREATE_COMIC_REQUEST.test(request.url())) {
			ctx.createComicBody = request.postData() ?? '';
		}
	});
}

/** The comic the create form just made, read as stored. */
async function madeComic(page: Page, ctx: Ctx) {
	await expect(page).toHaveURL(COMIC_URL);
	ctx.newComic = await storedComic(page, page.url().split('/').at(-1) ?? '');
	return ctx.newComic;
}

async function makeNewComic(page: Page, ctx: Ctx) {
	const createPage = await startFrom(page, ctx);
	await createPage.submit();
	return madeComic(page, ctx);
}

/** What a request sent, plain and form-decoded, to look for text in it. */
const sentText = (ctx: Ctx) =>
	[ctx.createComicBody ?? '', ...new URLSearchParams(ctx.createComicBody ?? '').values()].join(
		'\n',
	);

const earlierPanelsIn = (ctx: Ctx) =>
	comicFrom(ctx).panels.map((panel) => sentText(ctx).includes(panel.id));

Given(
	'I made a comic in the {string} style with {string} images',
	async ({ page, ctx }, style: string, format: string) => {
		const imageFormat = formatNamed(format);
		ctx.comic = await storedComic(page, await createComic(page, undefined, { style, imageFormat }));
	},
);

When('I open its comic page', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
});

Then('a {string} link sits beside {string}', async ({ page }, label: string, beside: string) => {
	expect(label).toBe(m.newComicWithCharacters());
	expect(beside).toBe(m.viewComic());
	await expect(newLink(page)).toBeVisible();
	const link = await newLink(page).boundingBox();
	const view = await page.getByRole('link', { name: m.viewComic(), exact: true }).boundingBox();
	expect(link && view && Math.abs(link.y - view.y) < view.height).toBe(true);
});

Then(
	"it opens the {string} page with {string} and the comic's title at the top",
	async ({ page, ctx }, pageName: string, from: string) => {
		expect(pageName).toBe(m.createNewComic());
		expect(from).toBe(m.createComicCharactersFrom({ title: '' }).trim());
		await expect(newLink(page)).toBeVisible();
		await activate(page, newLink(page));
		const createPage = new CreatePage(page);
		await expect(page).toHaveURL(/\/comic\/create/);
		await expect(createPage.heading).toBeVisible();
		const note = page.getByText(m.createComicCharactersFrom({ title: comicFrom(ctx).title }));
		await expect(note).toBeVisible();
		const noteBox = await note.boundingBox();
		const urlBox = await createPage.urlInput.boundingBox();
		expect(noteBox && urlBox && noteBox.y < urlBox.y).toBe(true);
	},
);

When('I start a new comic with its characters', async ({ page, ctx }) => {
	await startFrom(page, ctx);
	captureCreateRequest(page, ctx);
});

Then(
	'{string} and {string} are chosen on the form',
	async ({ page }, style: string, format: string) => {
		await expect(new CreatePage(page).styleRadio(style)).toBeChecked();
		await expect.poll(() => selectedImageFormat(page)).toBe(format);
	},
);

When('I choose {string} and make the comic', async ({ page, ctx }, style: string) => {
	const createPage = new CreatePage(page);
	await createPage.chooseStyle(style);
	await createPage.submit();
	await madeComic(page, ctx);
});

Then('the new comic is in the {string} style', async ({ ctx }, style: string) => {
	expect(ctx.newComic?.style).toBe(styleId(style));
});

Then(
	'{string} is chosen and its description reads {string}',
	async ({ page }, style: string, description: string) => {
		const createPage = new CreatePage(page);
		await expect(createPage.styleRadio(style)).toBeChecked();
		await expect(createPage.customStyleInput).toHaveValue(description);
	},
);

Then('{string} is chosen over {string}', async ({ page }, chosen: string, other: string) => {
	expect(chosen).toBe(m.createComicContinueStory());
	expect(other).toBe(m.createComicNewStory());
	await expect(storyKind(page).getByRole('radio', { name: chosen })).toBeChecked();
	await expect(storyKind(page).getByRole('radio', { name: other })).not.toBeChecked();
	await expect(page.getByText(m.createComicContinueStoryHint())).toBeVisible();
});

When('I make the comic without a URL or a story', async ({ page, ctx }) => {
	await new CreatePage(page).submit();
	await madeComic(page, ctx);
});

Then('its comic page opens', async ({ page, ctx }) => {
	const comic = ctx.newComic;
	expect(comic, 'a step made a new comic').toBeDefined();
	await expect(page).toHaveURL(COMIC_URL);
	await expect(page.getByRole('heading', { name: comic?.title ?? '', exact: true })).toBeVisible();
});

Then("the AI was given the earlier comic's panels to continue from", async ({ ctx }) => {
	expect(earlierPanelsIn(ctx)).not.toContain(false);
});

Then("the AI was not given the earlier comic's panels", async ({ ctx }) => {
	expect(ctx.createComicBody, 'the create-comic request was seen').toBeTruthy();
	expect(earlierPanelsIn(ctx)).not.toContain(true);
});

When(
	'I start a new comic with its characters, choose {string} and leave the URL and story empty',
	async ({ page, ctx }, kind: string) => {
		expect(kind).toBe(m.createComicNewStory());
		await startFrom(page, ctx);
		captureCreateRequest(page, ctx);
		ctx.comicsBefore = (await storedComics(page)).length;
		await chooseRadio(page, storyKind(page), kind);
		await expect(page.getByText(m.createComicNewStoryHint())).toBeVisible();
		await new CreatePage(page).submitToServer();
	},
);

When('I add a story and make the comic', async ({ page, ctx }) => {
	const createPage = new CreatePage(page);
	await createPage.pasteStory(STORY);
	await createPage.submit();
	await madeComic(page, ctx);
});

When('I make a new comic with its characters', async ({ page, ctx }) => {
	// The earlier comic as it is now: a panel image may have changed a character's look.
	ctx.comic = await storedComic(page, comicFrom(ctx).id);
	captureCreateRequest(page, ctx);
	await makeNewComic(page, ctx);
});

const sameCharacter = (character: Comic['characters'][number]) => ({
	id: character.id,
	name: character.name,
	description: describe(character),
});

Then(
	'the new comic has every earlier character with the same name and description, red hair and green coat included',
	async ({ ctx }) => {
		const earlier = comicFrom(ctx).characters.map(sameCharacter);
		const now = ctx.newComic?.characters.map(sameCharacter) ?? [];
		expect(earlier.some(({ description }) => /red hair/i.test(description))).toBe(true);
		expect(earlier.some(({ description }) => /green coat/i.test(description))).toBe(true);
		for (const character of earlier) {
			expect(now).toContainEqual(character);
		}
	},
);

Then('the AI may add a character the story needs', async ({ ctx }) => {
	const known = new Set(comicFrom(ctx).characters.map(({ id }) => id));
	expect(ctx.newComic?.characters.some(({ id }) => !known.has(id))).toBe(true);
});

Then(
	'the earlier comic has the same title, characters and panels as before',
	async ({ page, ctx }) => {
		const before = comicFrom(ctx);
		const after = await storedComic(page, before.id);
		expect(after.title).toBe(before.title);
		expect(after.characters).toEqual(before.characters);
		expect(after.panels).toEqual(before.panels);
	},
);
