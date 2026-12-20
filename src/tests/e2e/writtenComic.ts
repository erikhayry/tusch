// A comic the user writes, made and filled in through the UI as a user does (REQ-494, REQ-524).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from './bdd';
import { ComposerPage, type ComicFields } from './composer/pages/composerPage';
import { activate, chooseOption, typeInto } from './keyboard';
import { openComic, stored } from './panelImages';
import { castTab, pagesTab } from './workspace/steps/cast';
import { WorkspacePage } from './workspace/pages/workspacePage';

export const MIRA_LOOK = 'Tall woman in her 40s, red coat, grey bob';
const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;

/** Writes a comic through the composer's "Write it yourself" tab; no key is needed. */
export async function writeComic(
	page: Page,
	fields: Omit<ComicFields, 'mode' | 'source'> & { readonly title: string },
) {
	const composer = new ComposerPage(page);
	await composer.goto();
	await composer.fill({ mode: 'written', ...fields });
	await composer.create();
	await expect(page).toHaveURL(COMIC_ADDRESS);
	await expect(new WorkspacePage(page).title).toHaveText(fields.title);
	return page.url();
}

/** The Add character dialog, and the button that opens it on the Cast tab. */
export const characterDialog = (page: Page) =>
	page.getByRole('dialog', { name: m.addCharacter(), exact: true });

export async function addCharacterButton(page: Page) {
	const tab = await castTab(page);
	return tab.getByRole('button', { name: m.addCharacter(), exact: true });
}

/** Opens Add character and types a name and a look; empty ones stay empty. */
export async function fillCharacter(page: Page, name: string, look: string) {
	await activate(page, await addCharacterButton(page));
	const dialog = characterDialog(page);
	const nameField = dialog.getByLabel(m.characterName(), { exact: true });
	await expect(nameField).toBeFocused();
	if (name !== '') {
		await page.keyboard.type(name);
	}
	if (look !== '') {
		await typeInto(page, dialog.getByLabel(m.characterLook(), { exact: true }), look);
	}
	return dialog;
}

/** Adds a character and waits until the dialog has closed. */
export async function addCharacter(page: Page, name: string, look: string) {
	const dialog = await fillCharacter(page, name, look);
	await activate(page, dialog.getByRole('button', { name: m.addCharacter(), exact: true }));
	await expect(dialog).toHaveCount(0);
}

/** The storyboard's add button, which is "Add panel" until the comic has a panel. */
export const addPanelButton = (page: Page, name: string = m.addPanel()) =>
	new WorkspacePage(page).storyboard.getByRole('button', { name, exact: true });

export const panelDialog = (page: Page, name: string = m.addPanel()) =>
	page.getByRole('dialog', { name, exact: true });

/** Opens the add-panel popup and types the scene; it doesn't press Add panel. */
export async function fillPanel(page: Page, ctx: Ctx, scene: string, name?: string) {
	await openComic(page, ctx);
	await pagesTab(page);
	await activate(page, addPanelButton(page, name));
	const dialog = panelDialog(page, name);
	const field = dialog.getByLabel(m.whatHappens(), { exact: true });
	await expect(field).toBeFocused();
	if (scene !== '') {
		await page.keyboard.type(scene);
	}
	return dialog;
}

/** Adds a written panel at the end and waits until it is stored. */
export async function addWrittenPanel(page: Page, ctx: Ctx, scene: string) {
	const before = (await stored(page, ctx)).panels.length;
	const name = before === 0 ? m.addPanel() : m.addPanelAfter({ number: before });
	const dialog = await fillPanel(page, ctx, scene, name);
	await activate(page, dialog.getByRole('button', { name: m.addPanel(), exact: true }));
	await expect(dialog).toHaveCount(0);
	await expect.poll(async () => (await stored(page, ctx)).panels.length).toBe(before + 1);
}

/** Adds a line for a character to the open panel, and waits until it is stored. */
export async function addLine(page: Page, ctx: Ctx, speaker: string, text: string) {
	const inspector = new WorkspacePage(page).inspector;
	await chooseOption(page, inspector.getByRole('combobox', { name: m.speaker() }), speaker);
	await typeInto(page, inspector.getByLabel(m.newLine(), { exact: true }), text);
	await activate(page, inspector.getByRole('button', { name: m.addLine(), exact: true }));
	await expect
		.poll(async () => (await stored(page, ctx)).panels[0]?.dialogue.map((line) => line.text))
		.toContain(text);
}

/** Every character object a request body names, wherever the request keeps them. */
export function charactersIn(body: string) {
	const found: Array<Record<string, unknown>> = [];
	const walk = (value: unknown) => {
		if (Array.isArray(value)) {
			value.forEach(walk);
		} else if (value !== null && typeof value === 'object') {
			const record = value as Record<string, unknown>;
			if (typeof record.name === 'string' && 'images' in record === false && 'look' in record) {
				found.push(record);
			}
			Object.values(record).forEach(walk);
		}
	};
	walk(JSON.parse(body));
	return found;
}
