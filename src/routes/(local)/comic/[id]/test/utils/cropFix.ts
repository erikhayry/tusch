import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { budgetSetupStep } from '../../../../../../tests/e2e/createdComic';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../tests/e2e/storage';
import { characterSection, cropDialog } from './comicPage';

type Asset = { src: string; width: number; height: number };
/** A stored character image as localStorage holds it, `previous` included. */
export type Crop = {
	id: string;
	head: Asset;
	full: Asset;
	previous?: { head: Asset; full: Asset };
};

/** The comic's first character and the crop names of panel `number`. */
export function cropOf(comic: Comic, number = 1) {
	const panel = comic.panels[number - 1];
	const [character] = comic.characters;
	if (!panel || !character) {
		throw new Error(`comic ${comic.id} needs panel ${number} and a character`);
	}
	return {
		comicId: comic.id,
		panelId: panel.id,
		characterId: character.id,
		params: { name: character.name, number, title: panel.editorialTitle },
	};
}

export type CropOf = ReturnType<typeof cropOf>;

/** The character's crops of the panel, read straight from localStorage so `previous` is kept. */
export function storedCrops(page: Page, crop: CropOf): Promise<Crop[]> {
	return page.evaluate(
		(ids) => {
			const { comics } = JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}');
			const comic = comics.find((c: { id: string }) => c.id === ids.comicId);
			const character = comic?.characters.find((c: { id: string }) => c.id === ids.characterId);
			return (character?.images ?? []).filter(
				(image: { panelId: string }) => image.panelId === ids.panelId,
			);
		},
		{ comicId: crop.comicId, panelId: crop.panelId, characterId: crop.characterId },
	);
}

/** The crop the card shows for the panel: the most recent one. */
export async function currentCrop(page: Page, crop: CropOf): Promise<Crop> {
	const found = (await storedCrops(page, crop)).at(-1);
	if (!found) {
		throw new Error('expected a stored crop for the panel');
	}
	return found;
}

export const filesOf = (crop: { head: Asset; full: Asset }) => [crop.head.src, crop.full.src];

/** The head crop's thumbnail in the card; exact, as the buttons' names contain it. */
export const headControl = (page: Page, crop: CropOf): Locator =>
	characterSection(page, crop.params.name).getByLabel(m.characterHeadAlt(crop.params), {
		exact: true,
	});
// The fix and undo actions are in the crop's dialog, which is portalled out of the card (#472).
export const fixButton = (page: Page, crop: CropOf) =>
	cropDialog(page).getByRole('button', { name: m.fixCharacterCrop(crop.params) });
export const undoButton = (page: Page, crop: CropOf) =>
	cropDialog(page).getByRole('button', { name: m.undoCharacterCropFix(crop.params) });

/** Open the crop's dialog with the keyboard, unless it is open already. */
export async function openCropDialog(page: Page, crop: CropOf) {
	if (await cropDialog(page).isVisible()) {
		return;
	}
	await activate(page, headControl(page, crop));
	await expect(cropDialog(page)).toBeVisible();
}

/** Fail fast on a missing button instead of tabbing through the page for it. */
export async function activateVisible(page: Page, button: Locator) {
	await expect(button).toBeVisible();
	await activate(page, button);
}

/** Fix the crop and wait until the stored head crop is a new file. */
export async function fixCrop(page: Page, crop: CropOf): Promise<Crop> {
	// An AI round trip through the UI, like making an image (#559).
	budgetSetupStep();
	const before = await currentCrop(page, crop);
	await openCropDialog(page, crop);
	await activateVisible(page, fixButton(page, crop));
	await expect.poll(async () => (await currentCrop(page, crop)).head.src).not.toBe(before.head.src);
	return currentCrop(page, crop);
}

export async function undoFix(page: Page, crop: CropOf) {
	await openCropDialog(page, crop);
	await activateVisible(page, undoButton(page, crop));
	await expect(undoButton(page, crop)).toHaveCount(0);
}

export async function expectFilesGone(page: Page, names: string[]) {
	await expect
		.poll(async () => {
			const files = await storedFiles(page);
			return names.filter((name) => files.includes(name));
		})
		.toEqual([]);
}

/** A box mark on the panel image in the crop dialog, as fractions of the image. */
export type Mark = { left: number; top: number; width: number; height: number };

/** The full-body and head marks, in that order; they are `aria-hidden`, so read from their style. */
export async function readMarks(page: Page, crop: CropOf): Promise<Mark[]> {
	await openCropDialog(page, crop);
	const marks = cropDialog(page).locator('span[aria-hidden="true"].absolute');
	await expect(marks).toHaveCount(2);
	return marks.evaluateAll((spans) =>
		spans.map((span) => {
			const { left, top, width, height } = (span as HTMLElement).style;
			const [l, t, w, h] = [left, top, width, height].map((value) => parseFloat(value) / 100);
			return { left: l, top: t, width: w, height: h };
		}),
	);
}
