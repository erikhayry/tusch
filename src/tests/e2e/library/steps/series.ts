// Series in the Library: comics made from each other as one stack (REQ-533, REQ-581-3).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { makeEpisode } from '../../episodes';
import { activate } from '../../keyboard';
import { storedComic, storedComics } from '../../storage';
import { LibraryPage } from '../pages/libraryPage';

/** The library, opened unless it is already showing. */
async function libraryOf(page: Page) {
	const library = new LibraryPage(page);
	if (new URL(page.url()).pathname !== '/') {
		await library.goto();
	}
	await expect(library.heading).toBeVisible();
	return library;
}

/** The stored title of the scenario's comic number `n` (1 is the first made). */
const titleOf = async (page: Page, ctx: Ctx, n: number) =>
	(await storedComic(page, ctx.comicUrls![n - 1]!)).title;

/** A stack's tile shows its first comic's title and the episode count (REQ-533-1). */
async function expectStack(page: Page, title: string, episodes: number) {
	const library = await libraryOf(page);
	await expect(library.seriesButtons).toHaveCount(1);
	const stack = library.series(title);
	await expect(stack.getByRole('heading', { level: 2 }).first()).toHaveText(title);
	await expect(stack).toContainText(m.episodeCount({ count: episodes }));
	return library;
}

/** The ids the open stack lists, in its order, read from their Read links. */
async function listedIds(page: Page, title: string) {
	const library = await libraryOf(page);
	const episodes = await library.openSeries(title);
	const hrefs = await episodes
		.getByRole('link', { name: new RegExp(`^${m.readComic({ title: '' })}`) })
		.evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
	return hrefs.map((href) => href.split('/')[2]);
}

const idOf = (address: string) => new URL(address).pathname.split('/')[2];

Given('I made a new episode from it', async ({ page, ctx }) => {
	await makeEpisode(page, ctx);
	// The scenario's comic stays the first one: the episodes are made from it.
	ctx.comicUrl = ctx.comicUrls![0]!;
});

Given('I made two new episodes from it', async ({ page, ctx }) => {
	await makeEpisode(page, ctx);
	ctx.comicUrl = ctx.comicUrls![0]!;
	await makeEpisode(page, ctx);
	ctx.comicUrl = ctx.comicUrls![0]!;
});

Given('from that episode I made another one, choosing "New story"', async ({ page, ctx }) => {
	ctx.comicUrl = ctx.comicUrls!.at(-1)!;
	await makeEpisode(page, ctx, {
		storyKind: 'new',
		source: 'https://example.com/another-article',
	});
});

Then(
	`I see one stack labelled with the first comic's title and {string}`,
	async ({ page, ctx }, count: string) => {
		const episodes = Number(/\d+/.exec(count)?.[0]);
		expect(count).toBe(m.episodeCount({ count: episodes }));
		await expectStack(page, await titleOf(page, ctx, 1), episodes);
	},
);

Then(
	`I see one stack labelled with the earlier comic's title and {string}`,
	async ({ page, ctx }, count: string) => {
		const episodes = Number(/\d+/.exec(count)?.[0]);
		expect(count).toBe(m.episodeCount({ count: episodes }));
		await expectStack(page, await titleOf(page, ctx, 1), episodes);
	},
);

Then('opening the stack lists both comics, the first one first', async ({ page, ctx }) => {
	const title = await titleOf(page, ctx, 1);
	expect(await listedIds(page, title)).toEqual(ctx.comicUrls!.map(idOf));
});

Then(
	`I see one stack labelled with the first comic's title and "3 episodes", listing them in the order they were made`,
	async ({ page, ctx }) => {
		const title = await titleOf(page, ctx, 1);
		await expectStack(page, title, 3);
		expect(await listedIds(page, title)).toEqual(ctx.comicUrls!.map(idOf));
	},
);

Then('I see no stack, and both comics are single tiles', async ({ page }) => {
	const library = await libraryOf(page);
	await expect(library.seriesButtons).toHaveCount(0);
	await expect(library.tiles).toHaveCount(2);
	await expect(library.readLinks).toHaveCount(2);
});

When('I delete the first comic from my library', async ({ page, ctx }) => {
	ctx.titles = await Promise.all(ctx.comicUrls!.map((_, at) => titleOf(page, ctx, at + 1)));
	const library = await libraryOf(page);
	const episodes = await library.openSeries(ctx.titles[0]!);
	const first = episodes.getByRole('listitem').first();
	await library.chooseDelete(first);
	await activate(page, library.dialog.getByRole('button', { name: m.deleteComicConfirm() }));
	await expect(library.dialog).toHaveCount(0);
	await expect
		.poll(async () => (await storedComics(page)).map(({ id }) => id))
		.toEqual(ctx.comicUrls!.slice(1).map(idOf));
});

Then(
	`the other two stay one stack, labelled with the second comic's title and "2 episodes"`,
	async ({ page, ctx }) => {
		const title = ctx.titles![1]!;
		await expectStack(page, title, 2);
		expect(await listedIds(page, title)).toEqual(ctx.comicUrls!.slice(1).map(idOf));
	},
);

Then('I see no stack, and the new episode is an ordinary tile', async ({ page, ctx }) => {
	const library = await libraryOf(page);
	await expect(library.seriesButtons).toHaveCount(0);
	await expect(library.tiles).toHaveCount(1);
	await expect(library.edit(ctx.titles![1]!)).toHaveAttribute(
		'href',
		new URL(ctx.comicUrls![1]!).pathname,
	);
});

When('I choose "Delete" for the first comic in my library', async ({ page, ctx }) => {
	ctx.titles = await Promise.all(ctx.comicUrls!.map((_, at) => titleOf(page, ctx, at + 1)));
	const library = await libraryOf(page);
	const episodes = await library.openSeries(ctx.titles[0]!);
	await library.chooseDelete(episodes.getByRole('listitem').first());
});

Then(
	'the dialog says that the second comic becomes the first episode of the series',
	async ({ page, ctx }) => {
		await expect(new LibraryPage(page).dialog).toContainText(
			m.deleteSeriesHead({ title: ctx.titles![1]! }),
		);
	},
);
