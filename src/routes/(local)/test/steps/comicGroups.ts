import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, test, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../tests/e2e/bdd';
import { confirmDeletion } from '../../../../tests/e2e/confirm';
import { createComic, storedComic } from '../../../../tests/e2e/createdComic';
import { madeComic, startFrom, STORY, storyKind } from '../../../../tests/e2e/fromComic';
import { activate, chooseRadio } from '../../../../tests/e2e/keyboard';
import { LandingPage } from '../utils/landingPage';

// Every comic keeps the mock's one title, so a card is found by its comic's id, never by title.

/** The comics made so far, the first one included. */
const madeIn = (ctx: Ctx) => (ctx.madeComics ??= [comicFrom(ctx)]);

/** A new comic made from `source` through the create form, as a user does. */
async function makeFrom(page: Page, ctx: Ctx, source: Comic, kind?: string) {
	const createPage = await startFrom(page, source);
	if (kind) {
		await chooseRadio(page, storyKind(page), kind);
		await createPage.pasteStory(STORY);
	}
	await createPage.submit();
	const made = await madeComic(page, ctx);
	madeIn(ctx).push(made);
}

Given('I made two comics from the article {string}', async ({ page, ctx }, url: string) => {
	test.slow();
	ctx.madeComics = [];
	for (let made = 0; made < 2; made++) {
		ctx.comic = await storedComic(page, await createComic(page, url));
		ctx.madeComics.push(ctx.comic);
	}
});

Given('I made a new comic with its characters', async ({ page, ctx }) => {
	await makeFrom(page, ctx, comicFrom(ctx));
});

Given('I made two new comics with its characters', async ({ page, ctx }) => {
	test.slow();
	await makeFrom(page, ctx, comicFrom(ctx));
	await makeFrom(page, ctx, comicFrom(ctx));
});

Given(
	'from that new comic I made another one, choosing {string}',
	async ({ page, ctx }, kind: string) => {
		expect(kind).toBe(m.createComicNewStory());
		await makeFrom(page, ctx, madeIn(ctx).at(-1) ?? comicFrom(ctx), kind);
	},
);

When('I delete the first comic from my library', async ({ page, ctx }) => {
	const landingPage = await new LandingPage(page).goto();
	const first = madeIn(ctx)[0];
	const button = landingPage
		.cardOf(first?.id ?? '')
		.getByRole('button', { name: /^Delete Comic / });
	await activate(page, button);
	await confirmDeletion(page);
});

/** The one group on the page: headed with the comic's title and the count, cards in order. */
export async function expectOneGroup(page: Page, headed: Comic | undefined, comics: Comic[]) {
	const groups = new LandingPage(page).groups;
	await expect(groups).toHaveCount(1);
	const group = groups.first();
	const count = m.comicGroupCount({ count: comics.length });
	await expect(group.getByRole('heading', { level: 2 })).toContainText(headed?.title ?? '');
	await expect(group.getByText(count, { exact: true })).toBeVisible();
	const hrefs = await group
		.getByRole('link', { name: /^Edit / })
		.evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
	expect(hrefs.map((href) => href.split('/').at(-1))).toEqual(comics.map(({ id }) => id));
}

Then(
	"I see a group headed with the first comic's title and {string}",
	async ({ page, ctx }, count: string) => {
		const comics = madeIn(ctx);
		expect(count).toBe(m.comicGroupCount({ count: comics.length }));
		await expectOneGroup(page, comics[0], comics);
	},
);

Then("the group shows both comics' cards, the first one first", async ({ page, ctx }) => {
	const [first, second] = madeIn(ctx);
	const group = new LandingPage(page).groups.first();
	await expect(group.getByRole('link', { name: /^Read / })).toHaveCount(2);
	await expect(group.getByRole('link', { name: /^Edit / }).first()).toHaveAttribute(
		'href',
		new RegExp(`/comic/${first?.id}$`),
	);
	await expect(group.getByRole('link', { name: /^Edit / }).last()).toHaveAttribute(
		'href',
		new RegExp(`/comic/${second?.id}$`),
	);
});

Then(
	"I see one group headed with the first comic's title and {string}, in the order they were made",
	async ({ page, ctx }, count: string) => {
		const comics = madeIn(ctx);
		expect(count).toBe(m.comicGroupCount({ count: comics.length }));
		await expectOneGroup(page, comics[0], comics);
	},
);

/** No group, and these comics are cards of the single grid, which ends in the create tile. */
async function expectSingleCards(page: Page, comics: Comic[]) {
	const landingPage = new LandingPage(page);
	await expect(landingPage.groups).toHaveCount(0);
	await expect(landingPage.cards).toHaveCount(comics.length + 1);
	for (const { id } of comics) {
		await expect(
			landingPage.cards.filter({ has: page.locator(`a[href$="/comic/${id}"]`) }),
		).toHaveCount(1);
	}
	await expect(landingPage.createTile).toHaveAttribute('href', '/comic/create');
	await expect(landingPage.cards.last()).toContainText(m.createNewComic());
}

Then(
	'I see no group, and both comics are single cards beside the {string} tile',
	async ({ page, ctx }, tile: string) => {
		expect(tile).toBe(m.createNewComic());
		await expectSingleCards(page, madeIn(ctx));
	},
);

Then(
	"the other two stay one group, headed with the second comic's title and {string}",
	async ({ page, ctx }, count: string) => {
		const rest = madeIn(ctx).slice(1);
		expect(count).toBe(m.comicGroupCount({ count: rest.length }));
		await expectOneGroup(page, rest[0], rest);
	},
);

Then('I see no group, and the new comic is a single card', async ({ page, ctx }) => {
	expect(ctx.newComic, 'a step made a new comic').toBeDefined();
	await expectSingleCards(page, ctx.newComic ? [ctx.newComic] : []);
});
