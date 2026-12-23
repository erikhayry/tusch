// The comic's stored crops, and the inspector a crop opens in.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { anyActivityCard } from '../activityCard';
import type { Ctx } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';
import { activate } from '../keyboard';
import { stored } from '../panelImages';
import { castTab, showCharacter } from './steps/cast';
import { cropFrom } from './references';

export type Crop = Comic['characters'][number]['images'][number];
export type Box = { x: number; y: number; width: number; height: number };

export const first = (comic: Comic) => comic.characters[0]!;

/** The first character's crop of panel `number`'s image, as stored now. */
export async function cropNow(page: Page, ctx: Ctx, number = 1) {
	const comic = await stored(page, ctx);
	return { comic, crop: cropFrom(comic, number, first(comic)) };
}

export const thumb = (tab: ReturnType<Page['locator']>, name: string, number: number) =>
	tab.getByRole('button', { name: m.castHeadIn({ name, number }), exact: true });

export const inspector = (page: Page, name: string, number: number) =>
	page.getByRole('dialog', { name: m.characterCropTitle({ name, number }), exact: true });

/** Opens the comic at 1280 px on its Cast tab. */
export async function openCast(page: Page, ctx: Ctx) {
	await page.setViewportSize({ width: 1280, height: 900 });
	await gotoHydrated(page, ctx.comicUrl!);
	return castTab(page);
}

/** Opens the first character's crop of panel `number` in the inspector, by keyboard. */
export async function openCrop(page: Page, ctx: Ctx, number = 1) {
	const comic = await stored(page, ctx);
	const { name } = first(comic);
	await openCast(page, ctx);
	const tab = await showCharacter(page, name);
	await activate(page, thumb(tab, name, number));
	const dialog = inspector(page, name, number);
	await expect(dialog).toBeVisible();
	// Focus has moved into it, so the next Tab walks its controls (#447).
	await expect(dialog.getByRole('button', { name: m.cropBox() })).toBeFocused();
	return { dialog, name, tab };
}

export const button = (dialog: ReturnType<Page['locator']>, name: string) =>
	dialog.getByRole('button', { name, exact: true });

/** Presses Fix crop and waits until the fixed crop is stored and the card has gone. */
export async function fix(page: Page, ctx: Ctx) {
	const { name, dialog } = await openCropIfClosed(page, ctx);
	const before = (await cropNow(page, ctx)).crop;
	await activate(page, button(dialog, m.fixCrop()));
	await expect(anyActivityCard(page, 'cropFix')).toHaveCount(0, { timeout: 30_000 });
	await expect
		.poll(async () => (await cropNow(page, ctx)).crop?.head.src)
		.not.toBe(before?.head.src);
	await expect(
		dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) }),
	).toBeVisible();
	return (await cropNow(page, ctx)).crop!;
}

export async function openCropIfClosed(page: Page, ctx: Ctx) {
	const comic = await stored(page, ctx);
	const { name } = first(comic);
	const dialog = inspector(page, name, 1);
	if (await dialog.isVisible()) {
		return { dialog, name };
	}
	return openCrop(page, ctx);
}

export const filesOf = (crop?: Pick<Crop, 'head' | 'full'>) =>
	crop ? [crop.head.src, crop.full.src] : [];

/** Every image file the comic refers to. */
export const referenced = (comic: Comic) =>
	new Set([
		...[comic.cover?.portrait?.src, comic.cover?.landscape?.src],
		...comic.panels.flatMap((panel) => [
			panel.image?.portrait?.src,
			panel.image?.landscape?.src,
			panel.previousImage?.image.portrait?.src,
			panel.previousImage?.image.landscape?.src,
		]),
		...comic.characters.flatMap(({ images }) =>
			images.flatMap((image) => [...filesOf(image), ...filesOf(image.previous)]),
		),
	]);
