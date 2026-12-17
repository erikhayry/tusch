// Panel images, made through the stage as a user makes them.
import { expect, type Page } from '@playwright/test';
import type { Comic } from '#lib/types/comic.ts';
import type { Ctx } from './bdd';
import { gotoHydrated } from './gotoHydrated';
import { control, type Plan } from './requests';
import { storedComic } from './storage';
import { WorkspacePage } from './workspace/pages/workspacePage';

export const comicOf = (ctx: Ctx) => {
	if (!ctx.comicUrl) {
		throw new Error('The scenario made no comic');
	}
	return ctx.comicUrl;
};

export const stored = (page: Page, ctx: Ctx) => storedComic(page, comicOf(ctx));

/** The files of a stored image: one per variant. */
export const filesOf = (image?: Comic['cover']) =>
	[image?.portrait?.src, image?.landscape?.src].filter((src): src is string => Boolean(src));

export const panelFiles = async (page: Page, ctx: Ctx, index = 0) =>
	filesOf((await stored(page, ctx)).panels[index]?.image);

/** Opens panel `number` from the storyboard, opening the comic first when elsewhere. */
export async function openPanel(page: Page, ctx: Ctx, number: number) {
	const workspace = new WorkspacePage(page);
	const comicPath = new URL(comicOf(ctx), 'http://tusch').pathname;
	if (!new URL(page.url()).pathname.startsWith(comicPath)) {
		await gotoHydrated(page, comicOf(ctx));
	}
	await workspace.openPanel(number);
	return workspace;
}

/** Makes panel `number`'s image and waits for it; `instructions` go in the drawer. */
export async function makeImage(page: Page, ctx: Ctx, number = 1, instructions = '') {
	const before = await panelFiles(page, ctx, number - 1);
	const workspace = await openPanel(page, ctx, number);
	await workspace.makeImage(instructions);
	await expect.poll(() => panelFiles(page, ctx, number - 1)).not.toEqual(before);
	return workspace;
}

/** Starts panel `number`'s image with the request held or failed as planned. */
export async function startImage(page: Page, ctx: Ctx, plan: Plan, number = 1, text = '') {
	ctx.requests = await control(page, 'panelImage', plan);
	ctx.card = 'panel';
	ctx.typed = text;
	const workspace = await openPanel(page, ctx, number);
	ctx.panelBefore = (await stored(page, ctx)).panels[number - 1];
	await workspace.startImage(text);
	return workspace;
}

/** `text` as a regular expression that matches it literally. */
export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
