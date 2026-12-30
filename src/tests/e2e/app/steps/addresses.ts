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

When(
	/^I open (a comic that doesn't exist|the viewer of a comic that doesn't exist|a panel that doesn't exist in my comic|my first comic with a panel of my second comic)$/,
	async ({ page, ctx }, address: string) => {
		const [first, second] = ctx.comicUrls!;
		const paths: Record<string, () => Promise<string>> = {
			"a comic that doesn't exist": async () => `/comic/${MISSING}`,
			"the viewer of a comic that doesn't exist": async () => `/comic/${MISSING}/read`,
			"a panel that doesn't exist in my comic": async () => `${first}/panel/${MISSING}`,
			'my first comic with a panel of my second comic': async () =>
				`${first}/panel/${(await storedComic(page, second!)).panels[0]!.id}`,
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
