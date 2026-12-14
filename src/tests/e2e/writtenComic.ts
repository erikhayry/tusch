import { m } from '#lib/paraglide/messages.js';
import type { ImageFormat } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { CreatePage } from '../../routes/(local)/comic/create/test/utils/createPage';
import { imageFormatSelect, IMAGE_FORMATS } from './imageFormat';
import { openAddPanel, addPanelDialog } from './addPanel';
import { budgetSetupStep, storedComic } from './createdComic';
import { gotoHydrated } from './gotoHydrated';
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

/** The popup's field for a written comic's panel: what happens in the picture (REQ-524-1). */
export const writtenPanelScene = (page: Page) =>
	addPanelDialog(page).getByRole('textbox', { name: m.writtenPanelSceneLabel(), exact: true });
export const addPanelSubmit = (page: Page) =>
	addPanelDialog(page).getByRole('button', { name: m.addPanel(), exact: true });

/**
 * Add a panel to a written comic through the popup: from the comic page while it has no
 * panels, else after its last panel, as a user does. Returns once the panel is saved.
 */
export async function addWrittenPanel(page: Page, comicId: string, scene: string) {
	budgetSetupStep();
	const before = (await storedComic(page, comicId)).panels;
	const last = before.at(-1);
	if (last) {
		await gotoHydrated(page, `/comic/${comicId}/${last.id}`);
	} else {
		await gotoHydrated(page, `/comic/${comicId}`);
	}
	const button = page.getByRole('button', {
		name: last ? m.addPanelAfter({ number: before.length }) : m.addPanel(),
		exact: true,
	});
	await openAddPanel(page, button);
	// Fail here, clearly, when the field is missing, instead of tabbing 80 times.
	await expect(writtenPanelScene(page)).toBeVisible();
	await typeInto(page, writtenPanelScene(page), scene);
	await activate(page, addPanelSubmit(page));
	await expect(addPanelDialog(page)).toBeHidden();
	await expect
		.poll(async () => (await storedComic(page, comicId)).panels.length)
		.toBe(before.length + 1);
}

/** Add a caption with the panel page's own form. */
export async function addCaptionToPanel(page: Page, caption: string) {
	await typeInto(page, page.getByRole('textbox', { name: m.newCaption(), exact: true }), caption);
	await activate(page, page.getByRole('button', { name: m.addCaption(), exact: true }));
	await expect(page.getByText(caption, { exact: true })).toBeVisible();
}

/**
 * Add a speech bubble on the panel page that is open. The form may sit in the page or
 * open from its button; either way the user presses "Add speech bubble", picks who says
 * it, types it and presses "Add speech bubble" again.
 */
export async function addSpeechBubble(page: Page, character: string, text: string) {
	const textField = page.getByRole('textbox', { name: m.speechBubbleText(), exact: true });
	if (!(await textField.isVisible())) {
		await activate(page, page.getByRole('button', { name: m.addSpeechBubble(), exact: true }));
	}
	await expect(textField).toBeVisible();
	await chooseOption(
		page,
		page.getByRole('combobox', { name: m.speechBubbleCharacter(), exact: true }),
		character,
	);
	await typeInto(page, textField, text);
	const scope = (await page.getByRole('dialog').count()) > 0 ? page.getByRole('dialog') : page;
	await activate(page, scope.getByRole('button', { name: m.addSpeechBubble(), exact: true }));
	await expect(
		page.getByRole('list', { name: m.dialogues() }).getByText(text, { exact: true }),
	).toBeVisible();
}

export const MIRA_LOOK = 'Tall woman in her 40s, red coat, grey bob';
export const FIRST_SCENE = 'Mira unfolds an old map on a kitchen table';

/** A comic written through the UI, with an optional character and one panel per scene. */
export async function writeComicWithPanels(
	page: Page,
	{ character, scenes }: { character?: { name: string; look: string }; scenes: string[] },
) {
	budgetSetupStep();
	const id = await writeComic(page, 'The Lost Map');
	if (character) {
		await addCharacter(page, character.name, character.look);
		await expect(addCharacterDialog(page)).toBeHidden();
	}
	for (const scene of scenes) {
		await addWrittenPanel(page, id, scene);
	}
	return storedComic(page, id);
}
