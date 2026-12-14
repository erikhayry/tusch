import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { characterTile } from '../../test/utils/comicPage';
import { PanelPage } from './utils/panelPage';

const captions = (page: Page) =>
	page.getByRole('list', { name: m.captions() }).getByRole('listitem');
const dialogue = (page: Page) =>
	page.getByRole('list', { name: m.dialogues() }).getByRole('listitem');

test(
	'a panel without an image shows captions, dialogue and the control to generate an image',
	{ tag: ['@REQ-010', '@REQ-015'] },
	async ({ page }) => {
		const { panel } = await PanelPage.openWithoutImage(page);
		expect(panel.image).toBeUndefined();

		await expect(captions(page)).toHaveCount(panel.captions.length);
		for (const caption of panel.captions) {
			await expect(page.getByText(caption, { exact: true })).toBeVisible();
		}
		await expect(dialogue(page)).toHaveCount(panel.dialogue.length);
		for (const line of panel.dialogue) {
			await expect(page.getByText(line.text, { exact: true })).toBeVisible();
		}
		await expect(page.getByRole('button', { name: m.addImage() })).toBeVisible();
		await expect(page.getByRole('button', { name: m.removeImage() })).toBeHidden();
		await expect(page.getByRole('img')).toHaveCount(0);
	},
);

test(
	'generating the first panel image shows the mock image and a character crop',
	{ tag: ['@REQ-015', '@REQ-018'] },
	async ({ page }) => {
		const { panelPage, comic, panel } = await PanelPage.openWithoutImage(page);
		const [character] = comic.characters;

		await activate(page, panelPage.createImageButton);

		await expect(panelPage.newImage).toBeVisible();
		await expect(panelPage.dialogueCharacterImage).toHaveCount(
			panel.dialogue.filter(({ characterId }) => characterId === character.id).length,
		);

		await gotoHydrated(page, `/comic/${comic.id}`);
		const entry = characterTile(page, character.name, 1);
		await expect(entry).toBeVisible();
		// The stored crop is shown in the character's gallery, so no preview is offered.
		await expect(
			entry.getByRole('button', {
				name: m.characterPreviewCrop({ name: character.name, number: 1 }),
			}),
		).toBeHidden();
		await expect(
			page.getByLabel(
				m.characterHeadAlt({ name: character.name, number: 1, title: panel.editorialTitle }),
			),
		).toBeVisible();
	},
);
