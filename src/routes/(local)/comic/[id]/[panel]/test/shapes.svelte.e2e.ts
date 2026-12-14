import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { PanelPage } from './utils/panelPage';

const captions = (page: Page) =>
	page.getByRole('list', { name: m.captions() }).getByRole('listitem');
const dialogue = (page: Page) =>
	page.getByRole('list', { name: m.dialogues() }).getByRole('listitem');

test(
	'a panel without an image shows captions, dialogue and the control to generate an image',
	{ tag: ['@REQ-010'] },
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
