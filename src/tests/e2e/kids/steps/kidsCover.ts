// A kids comic's cover screen (#758).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { control } from '../../requests';
import { storedComic } from '../../storage';
import { KidsPanelPage } from '../pages/kidsPanelPage';

/** The comic's own address, from the panel address starting a kids comic ends on. */
const coverAddress = (url: string) => new URL(url).pathname.replace(/\/panel\/[^/]+$/, '');

const drawCover = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: m.kidsDrawCover(), exact: true });

async function openCover(page: Page, url: string) {
	await gotoHydrated(page, coverAddress(url));
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

When("I open the comic's own address", async ({ page, ctx }) => {
	await openCover(page, ctx.comicUrl!);
});

Then(
	'the screen is titled {string} and offers {string}',
	async ({ page }, heading: string, button: string) => {
		expect(button).toBe(m.kidsDrawCover());
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
		await expect(drawCover(page)).toBeVisible();
	},
);

When("I open the comic's own address and press {string}", async ({ page, ctx }, button: string) => {
	expect(button).toBe(m.kidsDrawCover());
	ctx.requests = await control(page, 'coverImage');
	await openCover(page, ctx.comicUrl!);
	await activate(page, drawCover(page));
});

Then('the cover shows its picture', async ({ page, ctx }) => {
	await expect
		.poll(async () => (await storedComic(page, ctx.comicUrl!)).cover?.portrait)
		.toBeDefined();
	await expect(new KidsPanelPage(page).talk).toBeVisible();
});

Then(
	'the cover was asked for as a kids picture with {string} and no instructions',
	async ({ ctx }, scene: string) => {
		const sent = JSON.parse(ctx.requests!.bodies[0]!) as {
			kids?: boolean;
			instructions: string;
			globalInstructions?: string;
			comic: { panels: { visualDescription: string }[] };
		};
		expect(sent.kids).toBe(true);
		expect(sent.instructions).toBe('');
		expect(sent.globalInstructions).toBeUndefined();
		expect(sent.comic.panels.map((panel) => panel.visualDescription)).toEqual([scene]);
	},
);

Given('I drew my cover', async ({ page, ctx }) => {
	await openCover(page, ctx.comicUrl!);
	await activate(page, drawCover(page));
	await expect(new KidsPanelPage(page).talk).toBeVisible();
	ctx.firstPicture = (await storedComic(page, ctx.comicUrl!)).cover?.portrait?.src;
});

Then('only the new cover shows, and I can talk to the AI again', async ({ page, ctx }) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.pictures).toHaveCount(0);
	await expect(kids.talk).toBeFocused();
	const comic = await storedComic(page, ctx.comicUrl!);
	expect(comic.previousCover).toBeUndefined();
	expect(comic.cover?.portrait?.src).not.toBe(ctx.firstPicture);
});

When("I open the comic's own address and follow {string}", async ({ page, ctx }, link: string) => {
	await openCover(page, ctx.comicUrl!);
	await activate(page, page.getByRole('main').getByRole('link', { name: link, exact: true }));
});
