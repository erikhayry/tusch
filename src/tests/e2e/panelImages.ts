// Panel images, made through the stage as a user makes them.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageFormat, ImageVariant } from '#lib/types/comic.ts';
import type { Ctx } from './bdd';
import { gotoHydrated } from './gotoHydrated';
import { control, type Plan } from './requests';
import { storedComic } from './storage';
import { FORMAT_NAMES, WorkspacePage } from './workspace/pages/workspacePage';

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

/** The image format a scenario names (FORMAT_NAMES). */
export const formatNamed = (name: string): ImageFormat => {
	const format = FORMAT_NAMES[name];
	if (!format) {
		throw new Error(`No image format "${name}"`);
	}
	return format;
};

/** The variant tabs' names. */
export const VARIANT_TABS: Record<ImageVariant, () => string> = {
	portrait: m.variantTabPortrait,
	landscape: m.variantTabLandscape,
};

/** The comic's workspace, opened unless the page is already on it. */
export async function openComic(page: Page, ctx: Ctx) {
	const comicPath = new URL(comicOf(ctx), 'http://tusch').pathname;
	const path = new URL(page.url()).pathname;
	// The Reader's and page mode's addresses start with the comic's too, but aren't the workspace.
	if (
		!path.startsWith(comicPath) ||
		path === `${comicPath}/read` ||
		path.startsWith(`${comicPath}/page/`)
	) {
		await gotoHydrated(page, comicOf(ctx));
	}
	return new WorkspacePage(page);
}

/** Opens panel `number` from the storyboard, opening the comic first when elsewhere. */
export async function openPanel(page: Page, ctx: Ctx, number: number) {
	const workspace = await openComic(page, ctx);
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
	if (plan.hold) {
		// The request leaves a beat after the box closes (#880): a step that cancels it, or looks
		// at what shows meanwhile, starts from the request being held, not on its way.
		await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	}
	return workspace;
}

/** `text` as a regular expression that matches it literally. */
export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every line of panel 1's dialogue shows its speaker's head, and it has loaded. */
export async function expectHeads(page: Page) {
	const workspace = new WorkspacePage(page);
	const lines = workspace.inspector.getByRole('list').last().getByRole('listitem');
	await expect(lines.first()).toBeVisible();
	for (const line of await lines.all()) {
		// Its alt text is empty, since the name follows: it is no `img` role to look for.
		const head = line.locator('img');
		await expect(head).toBeVisible();
		expect(await head.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	}
}
