import type { Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import type { Ctx } from './bdd';
import type { ComicFields } from './composer/pages/composerPage';
import { createComic } from './createdComic';
import { makeCover } from './workspace/steps/cover';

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
	await makeCover(page, ctx);
	return ctx.comicUrl;
}
