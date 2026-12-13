import { m } from '#lib/paraglide/messages.js';
import type { ImageFormat } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { CreatePage } from '../../routes/(local)/comic/create/test/utils/createPage';
import { imageFormatSelect, IMAGE_FORMATS } from './imageFormat';
import { activate, chooseOption, chooseRadio, typeInto } from './keyboard';

/** The create page's "How do you want to start?" choice. */
export const startChoice = (page: Page) =>
	page.getByRole('radiogroup', { name: m.createComicStartLabel(), exact: true });
export const titleField = (page: Page) =>
	page.getByRole('textbox', { name: m.titleLabel(), exact: true });

/** Open the create page and choose "Write it yourself", as a user does. */
export async function chooseWriteYourself(page: Page) {
	const createPage = await new CreatePage(page).goto();
	// Fail here, clearly, when the choice is missing, instead of tabbing 80 times.
	await expect(startChoice(page)).toBeVisible();
	await chooseRadio(page, startChoice(page), m.createComicWriteYourself());
	await expect(titleField(page)).toBeVisible();
	return createPage;
}

/** Write a comic through the UI (no AI) and return its id. */
export async function writeComic(
	page: Page,
	title: string,
	{ style, imageFormat }: { style?: string; imageFormat?: ImageFormat } = {},
): Promise<string> {
	const createPage = await chooseWriteYourself(page);
	await typeInto(page, titleField(page), title);
	if (style !== undefined) {
		await createPage.chooseStyle(style);
	}
	if (imageFormat !== undefined) {
		await chooseOption(page, imageFormatSelect(page), IMAGE_FORMATS[imageFormat]());
	}
	await createPage.submit();
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	const id = page.url().split('/').at(-1);
	if (!id) {
		throw new Error('written comic has no id');
	}
	return id;
}

/** The popup "Add character" opens, as the add-panel popup (`addPanel.ts`). */
export const addCharacterButton = (page: Page) =>
	page.getByRole('button', { name: m.addCharacter(), exact: true });
export const addCharacterDialog = (page: Page) => page.getByRole('dialog');
export const characterName = (page: Page) =>
	addCharacterDialog(page).getByRole('textbox', { name: m.characterNameLabel(), exact: true });
export const characterLook = (page: Page) =>
	addCharacterDialog(page).getByRole('textbox', { name: m.characterLookLabel(), exact: true });
export const submitCharacter = (page: Page): Locator =>
	addCharacterDialog(page).getByRole('button', { name: m.addCharacter(), exact: true });

export async function openAddCharacter(page: Page) {
	await activate(page, addCharacterButton(page));
	await expect(addCharacterDialog(page)).toBeVisible();
}

/** Add a character through the popup; empty text leaves the field empty. */
export async function addCharacter(page: Page, name: string, look: string) {
	await openAddCharacter(page);
	await typeInto(page, characterName(page), name);
	await typeInto(page, characterLook(page), look);
	await activate(page, submitCharacter(page));
}
