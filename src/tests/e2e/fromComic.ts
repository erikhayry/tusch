import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { CreatePage } from '../../routes/(local)/comic/create/test/utils/createPage';
import { storedComic } from './createdComic';
import { gotoHydrated } from './gotoHydrated';
import { activate } from './keyboard';

export const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

export const STORY =
	'A lighthouse keeper finds a message in a bottle.\nIt leads her to a hidden cove.';

export const newLink = (page: Page) =>
	page.getByRole('link', { name: m.newComicWithCharacters(), exact: true });
export const storyKind = (page: Page) =>
	page.getByRole('radiogroup', { name: m.createComicStoryKind() });

/** Open the earlier comic's page and follow its "new comic" link, as a user does. */
export async function startFrom(page: Page, source: Comic) {
	await gotoHydrated(page, `/comic/${source.id}`);
	// Fail here, clearly, when the link is missing, instead of tabbing 80 times.
	await expect(newLink(page)).toBeVisible();
	await activate(page, newLink(page));
	await expect(page).toHaveURL(/\/comic\/create/);
	await expect(new CreatePage(page).heading).toBeVisible();
	return new CreatePage(page);
}

/**
 * The comic the create form just made, read as stored. `ctx` is the scenario's `Ctx`, typed
 * by the one field it sets: importing `Ctx` would make bdd.ts → views.ts → here a cycle.
 */
export async function madeComic(page: Page, ctx: { newComic?: Comic }) {
	await expect(page).toHaveURL(COMIC_URL);
	ctx.newComic = await storedComic(page, page.url().split('/').at(-1) ?? '');
	return ctx.newComic;
}
