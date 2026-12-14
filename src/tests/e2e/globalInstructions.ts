import { expect, type Page } from '@playwright/test';
import { CreatePage as SettingsPage } from '../../routes/settings/test/utils/createPage';

/** Save global instructions on /settings through the UI. */
export async function saveGlobalInstructions(page: Page, text: string): Promise<void> {
	const settingsPage = await new SettingsPage(page).goto();
	await settingsPage.saveGlobalInstructions(text);
	await page.reload();
	await expect(settingsPage.globalInstructionsInput).toHaveValue(text);
}
