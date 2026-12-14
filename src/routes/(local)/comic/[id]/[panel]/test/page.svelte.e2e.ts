import { expect, test } from '@playwright/test';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { PanelPage } from './utils/panelPage';

test(
	'shows character crops next to dialogue after generating a panel image',
	{ tag: '@REQ-018' },
	async ({ page }) => {
		const { panelPage, panel } = await PanelPage.openWithoutImage(page);
		await expect(panelPage.dialogueCharacterImage).toHaveCount(0);

		await activate(page, panelPage.createImageButton);
		await expect(panelPage.newImage).toBeVisible();

		// One head crop per dialogue line whose character appears in the new image.
		await expect(panelPage.dialogueCharacterImage).toHaveCount(panel.dialogue.length);
		await page.reload();
		await expect(panelPage.dialogueCharacterImage).toHaveCount(panel.dialogue.length);
	},
);
