import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from '../../bdd';
import { chooseOption, tabTo } from '../../keyboard';
import { SettingsPage } from '../pages/settingsPage';

/** A key the mock accepts; "an invalid key" holds the word the mock rejects. */
const KEY = 'sk-my-key';
const INVALID_KEY = 'an invalid key';

async function pickersShow(page: Page, text: string, image: string) {
	const settings = new SettingsPage(page);
	await expect(settings.picker('text')).toHaveText(text);
	await expect(settings.picker('image')).toHaveText(image);
}

Given(/^I'm on Settings before saving an (?:OpenAI|API) key$/, async ({ page }) => {
	await new SettingsPage(page).goto();
});

When(
	'I save my OpenAI key there and save the models {string} and {string} in the dialog that opens',
	async ({ page }, text: string, image: string) => {
		const settings = new SettingsPage(page);
		await settings.saveKey(KEY);
		await expect(settings.modelsDialog).toBeVisible();
		await settings.chooseModels(text, image, settings.modelsDialog);
		await expect(settings.modelsDialog).toHaveCount(0);
	},
);

When('I save my OpenAI key there', async ({ page }) => {
	await new SettingsPage(page).saveKey(KEY);
});

When('I close the models dialog with {string}', async ({ page }, button: string) => {
	expect(button).toBe(m.later());
	await new SettingsPage(page).closeModelsDialog();
});

Given(
	'I saved my OpenAI key and the models {string} and {string}',
	async ({ page }, text: string, image: string) => {
		const settings = new SettingsPage(page);
		await settings.goto();
		await settings.saveKey(KEY);
		await settings.chooseModels(text, image, settings.modelsDialog);
		await expect(settings.modelsDialog).toHaveCount(0);
	},
);

When('I save my OpenAI key again on Settings', async ({ page }) => {
	await new SettingsPage(page).saveKey(KEY);
	await expect(page.getByRole('status').filter({ hasText: m.keyAdded() })).toBeVisible();
});

When('I try to save an invalid OpenAI key there', async ({ page }) => {
	const settings = new SettingsPage(page);
	await settings.saveKey(INVALID_KEY);
	await expect(settings.keyGroup.getByText(m.invalidKey({ provider: 'OpenAI' }))).toBeVisible();
});

Then('no models dialog opens', async ({ page }) => {
	await expect(new SettingsPage(page).modelsDialog).toHaveCount(0);
});

When(
	'I save the models {string} and {string} on Settings',
	async ({ page }, text: string, image: string) => {
		const settings = new SettingsPage(page);
		await settings.chooseModels(text, image);
		await expect(page.getByRole('status').filter({ hasText: m.modelsSaved() })).toBeVisible();
	},
);

Then(
	/^the model pickers show "([^"]*)" and "([^"]*)", (without a reload|also after a reload)$/,
	async ({ page }, text: string, image: string, when: string) => {
		await pickersShow(page, text, image);
		if (when === 'also after a reload') {
			await new SettingsPage(page).goto();
			await pickersShow(page, text, image);
		}
	},
);

Then('the model pickers show no chosen model yet', async ({ page }) => {
	await pickersShow(page, m.chooseModel(), m.chooseModel());
});

Then('the model pickers are replaced by {string}', async ({ page }, hint: string) => {
	const settings = new SettingsPage(page);
	await expect(settings.modelsGroup.getByText(hint, { exact: true })).toBeVisible();
	await expect(settings.modelsGroup.getByRole('combobox')).toHaveCount(0);
});

Then('the model pickers show, and Tab reaches them', async ({ page }) => {
	const settings = new SettingsPage(page);
	for (const kind of ['text', 'image'] as const) {
		const picker = settings.picker(kind);
		await expect(picker).toBeVisible();
		await tabTo(page, picker);
	}
});

// REQ-449-5

When(/^I save (an invalid key|an empty key) on Settings$/, async ({ page }, key: string) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.saveKey(key === 'an empty key' ? '' : INVALID_KEY);
});

Then(
	'the activity card closes by itself, and {string} shows under the key field with no {string}',
	async ({ page }, message: string, tryAgain: string) => {
		const settings = new SettingsPage(page);
		await expect(settings.activityCard).toHaveCount(0);
		const shown = settings.keyGroup.getByText(message, { exact: true });
		await expect(shown).toBeVisible();
		await expect(settings.keyInput).toHaveAccessibleDescription(new RegExp(message));
		const [shownBox, inputBox] = [await shown.boundingBox(), await settings.keyInput.boundingBox()];
		expect(shownBox?.y).toBeGreaterThan(inputBox?.y ?? Infinity);
		await expect(page.getByRole('button', { name: tryAgain })).toHaveCount(0);
	},
);

// REQ-037

When('I choose {string} as the text model with the keyboard', async ({ page }, model: string) => {
	const settings = new SettingsPage(page);
	await chooseOption(page, settings.picker('text'), model);
});

Then('the text model shows {string}', async ({ page }, model: string) => {
	await expect(new SettingsPage(page).picker('text')).toHaveText(model);
});
