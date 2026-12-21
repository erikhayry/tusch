// New episodes, made from a comic through the UI as a user makes them (REQ-499, REQ-533, REQ-581).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from './bdd';
import { ComposerPage, type ComicFields } from './composer/pages/composerPage';
import { setUpAi } from './createdComic';
import { activate } from './keyboard';
import { openComic, stored } from './panelImages';
import { control } from './requests';
import { WorkspacePage } from './workspace/pages/workspacePage';
import { castTab } from './workspace/steps/cast';

const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;

/** The New episode link, at the top of the left panel's Cast tab (#794), which it opens. */
export async function newEpisodeLink(page: Page) {
	const tab = await castTab(page);
	if ((page.viewportSize()?.width ?? 0) < 768) {
		return tab.getByRole('link', { name: m.newEpisode(), exact: true });
	}
	// From 48em it is on the chosen character, in the right panel (#807).
	const row = tab.getByRole('list').getByRole('link').first();
	if ((await row.getAttribute('aria-current')) !== 'page') {
		await activate(page, row);
	}
	return new WorkspacePage(page).inspector.getByRole('link', {
		name: m.newEpisodeWithCast(),
		exact: true,
	});
}

/**
 * Opens the composer from the comic's New episode link, as a user does, keeping the comic as
 * it was so a step can compare it later.
 */
export async function startEpisode(page: Page, ctx: Ctx) {
	await openComic(page, ctx);
	ctx.before = await stored(page, ctx);
	await activate(page, await newEpisodeLink(page));
	await expect(page).toHaveURL(/\/new\?episodeOf=/);
	const composer = new ComposerPage(page);
	await expect(composer.submit).toBeVisible();
	return composer;
}

/**
 * Makes the next episode of the scenario's comic and waits for it to open; the comic made
 * becomes the scenario's comic, and every address is kept in order.
 */
export async function makeEpisode(page: Page, ctx: Ctx, fields: ComicFields = {}) {
	if (fields.mode !== 'written') {
		await setUpAi(page);
	}
	const composer = await startEpisode(page, ctx);
	ctx.requests = await control(page, 'comic');
	await composer.fill(fields);
	await composer.create();
	await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
	await expect(new WorkspacePage(page).title).toBeVisible();
	ctx.comicUrls = [...(ctx.comicUrls ?? [ctx.comicUrl!]), page.url()];
	ctx.comicUrl = page.url();
	return page.url();
}
