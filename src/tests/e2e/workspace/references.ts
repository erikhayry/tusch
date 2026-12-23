// A chip per character in the Redraw box, each a menu of its crops from other panels.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import type { Ctx } from '../bdd';
import { activate, tabToward } from '../keyboard';
import { panelFiles, stored } from '../panelImages';
import { control } from '../requests';
import { storedFileBase64 } from '../storage';
import { WorkspacePage } from './pages/workspacePage';

type Character = Comic['characters'][number];

// The comic as the steps read it

export const panelAt = (comic: Comic, number: number) => comic.panels[number - 1]!;

export const speaks = (comic: Comic, number: number, character: Character) =>
	panelAt(comic, number).dialogue.some(({ characterId }) => characterId === character.id);

export const placed = (comic: Comic, number: number, character: Character) => {
	const image = panelAt(comic, number).image;
	return (image?.portrait ?? image?.landscape)?.characters?.some(({ id }) => id === character.id);
};

/** A character's crop of panel `number`'s current image. */
export const cropFrom = (comic: Comic, number: number, character: Character) => {
	const panel = panelAt(comic, number);
	return character.images.find((image) =>
		panel.imageCropIds ? panel.imageCropIds.includes(image.id) : image.panelId === panel.id,
	);
};

/** The first character, in the comic's order, who speaks in every one of `numbers`. */
export const speakerOf = (comic: Comic, ...numbers: number[]) =>
	comic.characters.find((character) =>
		numbers.every((number) => speaks(comic, number, character)),
	)!;

/** The first character panel `number`'s image places who doesn't speak in it. */
export const silentIn = (comic: Comic, number: number) =>
	comic.characters.find(
		(character) => placed(comic, number, character) && !speaks(comic, number, character),
	)!;

/** Every image file the comic refers to: cover, panel images and crops, with their previous. */
export const referencedFiles = (comic: Comic) => {
	const variants = (image?: Comic['cover']) =>
		[image?.portrait?.src, image?.landscape?.src].filter((src) => src !== undefined);
	return new Set([
		...variants(comic.cover),
		...comic.panels.flatMap((panel) => [
			...variants(panel.image),
			...variants(panel.previousImage?.image),
		]),
		...comic.characters.flatMap(({ images }) =>
			images.flatMap(({ head, full, previous }) => [
				head.src,
				full.src,
				...(previous ? [previous.head.src, previous.full.src] : []),
			]),
		),
	]);
};

// The drawer and its chips

export const references = (page: Page) =>
	new WorkspacePage(page).stage.getByRole('group', { name: m.characterReferences(), exact: true });

export const chip = (page: Page, name: string) =>
	references(page).getByRole('button').filter({ hasText: name });

export const menuItems = (page: Page) => page.getByRole('menuitemradio');

/** Opens the Redraw box on the panel shown, unless it is open. */
export async function openDrawer(page: Page) {
	const workspace = new WorkspacePage(page);
	if (!(await workspace.send.isVisible())) {
		await activate(page, workspace.generate);
	}
	await expect(workspace.send).toBeVisible();
	return workspace;
}

/** Opens a chip's menu with Enter; the arrows then move through its crops. */
export async function openMenu(page: Page, name: string) {
	// The chips sit above the drawer's controls: back up to them, as a keyboard user does.
	await tabToward(page, chip(page, name));
	await page.keyboard.press('Enter');
	await expect(menuItems(page).first()).toBeVisible();
}

/** The labels a chip's menu offers, read with the menu open, then closed with Escape. */
export async function menuOf(page: Page, name: string) {
	await openMenu(page, name);
	const labels = (await menuItems(page).allTextContents()).map((label) => label.trim());
	await page.keyboard.press('Escape');
	await expect(menuItems(page)).toHaveCount(0);
	await expect(chip(page, name)).toBeFocused();
	return labels;
}

/** Picks `label` in a chip's menu: the arrows move to it, and Enter picks it. */
export async function pick(page: Page, name: string, label: string) {
	await openMenu(page, name);
	const target = menuItems(page).filter({ hasText: label });
	for (
		let step = 0;
		step < 10 && (await target.getAttribute('data-highlighted')) === null;
		step++
	) {
		await page.keyboard.press('ArrowDown');
	}
	await expect(target).toHaveAttribute('data-highlighted');
	await page.keyboard.press('Enter');
	await expect(menuItems(page)).toHaveCount(0);
}

export const panelLabel = (number: number) => m.panelNumber({ number });

/** Chooses a character's crop from panel `number` and keeps its full-body crop's bytes. */
export async function chooseReference(page: Page, ctx: Ctx, character: Character, number: number) {
	const comic = await stored(page, ctx);
	const crop = cropFrom(comic, number, character)!;
	await pick(page, character.name, panelLabel(number));
	await expect(chip(page, character.name)).toContainText(panelLabel(number));
	ctx.reference = {
		characterId: character.id,
		name: character.name,
		full: await storedFileBase64(page, crop.full.src),
	};
}

/** Sends the open drawer's request and waits until panel `number` has its new image. */
export async function send(page: Page, ctx: Ctx, number: number) {
	ctx.requests ??= await control(page, 'panelImage');
	ctx.card = 'panel';
	const before = await panelFiles(page, ctx, number - 1);
	const workspace = await openDrawer(page);
	await workspace.draw();
	await expect(workspace.image).toBeVisible({ timeout: 30_000 });
	await expect.poll(() => panelFiles(page, ctx, number - 1)).not.toEqual(before);
}

/** The image request the browser sent. */
export async function sent(ctx: Ctx) {
	await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	return JSON.parse(ctx.requests!.bodies.at(-1)!) as {
		characterReferences?: { characterId: string; characterName: string; image: string }[];
		characters: { id: string }[];
		image?: string;
		includeImage?: boolean;
		photoIds?: string[];
	};
}

/** The request sent exactly the chosen reference: its character's full-body crop. */
export async function expectOnlyReference(ctx: Ctx) {
	const { characterReferences = [] } = await sent(ctx);
	expect(characterReferences).toHaveLength(1);
	const [reference] = characterReferences;
	expect(reference?.characterId).toBe(ctx.reference!.characterId);
	expect(reference?.image.split(',')[1]).toBe(ctx.reference!.full);
}
