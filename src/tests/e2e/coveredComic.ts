import type { Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import type { Ctx } from './bdd';
import type { ComicFields } from './composer/pages/composerPage';
import { createComic } from './createdComic';
import { makeCover } from './workspace/steps/cover';

/** The cover is drawn on a wide screen, where it is selected as the comic opens. */
const WIDE = { width: 1280, height: 720 };

/**
 * Makes a comic and then draws its cover, as a user does: a new comic has none (#1075), and
 * a step that starts from a comic with a cover needs one to be there.
 */
export async function createComicWithCover(
	page: Page,
	ctx: Ctx,
	fields?: ComicFields,
	locale: Locale = 'en',
) {
	ctx.comicUrl = await createComic(page, fields, locale);
	const screen = page.viewportSize();
	if (screen && screen.width < WIDE.width) {
		await page.setViewportSize(WIDE);
	}
	// A setup step: what drawing the cover leaves for later steps would pass for the request,
	// the card or the comic the scenario is about.
	const { requests, card, before, filesBefore } = ctx;
	await makeCover(page, ctx);
	Object.assign(ctx, { requests, card, before, filesBefore });
	if (screen && screen.width < WIDE.width) {
		await page.setViewportSize(screen);
	}
	return ctx.comicUrl;
}
