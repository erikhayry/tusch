import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { createComicWithCover } from '../../coveredComic';
import { gotoHydrated } from '../../gotoHydrated';
import { storedComic } from '../../storage';
import { positionOf } from '../../workspace/pages/workspacePage';

/** A comic id no browser has. */
const MISSING = '00000000-0000-4000-8000-000000000000';

Given('I made two comics from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comicUrls = [
		await createComicWithCover(page, ctx, { source: url }),
		await createComicWithCover(page, ctx, { source: url }),
	];
});

When(
	/^I open (its comic page|its first panel) by its address, then reload it$/,
	async ({ page, ctx }, address: string) => {
		const { panels } = await storedComic(page, ctx.comicUrl!);
		await gotoHydrated(
			page,
			address === 'its first panel' ? `${ctx.comicUrl}/panel/${panels[0]!.id}` : ctx.comicUrl!,
		);
		await page.reload();
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	},
);

Then(
	/^it shows (the comic's title|"Panel 1") as its heading$/,
	async ({ page, ctx }, heading: string) => {
		if (heading === "the comic's title") {
			const { title } = await storedComic(page, ctx.comicUrl!);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
		} else {
			await expect(page.getByRole('main').getByText(positionOf(1))).toBeVisible();
		}
	},
);

const ADDRESSES = [
	"a comic that doesn't exist",
	"the viewer of a comic that doesn't exist",
	"a panel that doesn't exist in my comic",
	'my first comic with a panel of my second comic',
	"a page my comic doesn't have",
	"a character my comic doesn't have",
	"an address Tusch doesn't have",
	"a new episode of a comic that doesn't exist",
];

When(
	new RegExp(`^I open (${ADDRESSES.map((address) => address.replace(/\W/g, '.')).join('|')})$`),
	async ({ page, ctx }, address: string) => {
		const [first, second] = ctx.comicUrls ?? [ctx.comicUrl!];
		const paths: Record<string, () => Promise<string>> = {
			"a comic that doesn't exist": async () => `/comic/${MISSING}`,
			"the viewer of a comic that doesn't exist": async () => `/comic/${MISSING}/read`,
			"a panel that doesn't exist in my comic": async () => `${first}/panel/${MISSING}`,
			'my first comic with a panel of my second comic': async () =>
				`${first}/panel/${(await storedComic(page, second!)).panels[0]!.id}`,
			"a page my comic doesn't have": async () => `${first}/page/999`,
			"a character my comic doesn't have": async () => `${first}/cast/${MISSING}`,
			"an address Tusch doesn't have": async () => '/no/such/place',
			"a new episode of a comic that doesn't exist": async () => `/new?episodeOf=${MISSING}`,
		};
		await gotoHydrated(page, await paths[address]!());
	},
);

/** What not found says, by what is missing (REQ-024). */
const REASONS: Record<string, () => string> = {
	'Comic not found': m.comicNotFound,
	'Panel not found': m.panelNotFound,
};

Then('a 404 page says {string}', async ({ page }, message: string) => {
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.notFoundTitle());
	await expect(page.getByText(REASONS[message]!())).toBeVisible();
	await expect(page).toHaveTitle(`${m.notFoundTitle()} · ${m.tusch()}`);
});

Then(
	'a 404 page says {string}, with a link {string}',
	async ({ page, ctx }, message: string, back: string) => {
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.notFoundTitle());
		await expect(page.getByRole('main').getByText(message, { exact: true })).toBeVisible();
		const link = page.getByRole('main').getByRole('link', { name: back, exact: true });
		const toComic = back === 'Back to the comic';
		await expect(link).toHaveAttribute('href', toComic ? new URL(ctx.comicUrl!).pathname : '/');
	},
);

When("I open the Reader and its part of the app can't be fetched", async ({ page, ctx }) => {
	// The service worker answers from its cache before a route could, so the page goes past it.
	const session = await page.context().newCDPSession(page);
	await session.send('Network.enable');
	await session.send('Network.setBypassServiceWorker', { bypass: true });
	await page.route(/\/assets\/reader-[^/]*\.js$/, (route) => route.abort());
	await gotoHydrated(page, `${ctx.comicUrl}/read`);
});

Then(/^I see "(This part of Tusch couldn't load[^"]*)"$/, async ({ page }, words: string) => {
	await expect(page.getByRole('alert')).toHaveText(words);
});
