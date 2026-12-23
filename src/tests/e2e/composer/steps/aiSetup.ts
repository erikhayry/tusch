// What the AI needs, said and taken in New comic (#1001).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { MOCK_MODELS } from '#lib/server/ai/mock/responses.ts';
import { Given, Then, When } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { ComposerPage } from '../pages/composerPage';

const TYPED = 'A lost dog finds the way home.';

/** The two lines, either of which says that something is missing. */
const needs = (page: Page) =>
	new ComposerPage(page).dialog.getByText(new RegExp(`${m.needsKey()}|${m.needsModels()}`));

Given('I have no key and no models', async ({ page }) => {
	expect(await page.context().cookies()).toEqual([]);
});

Given('I have a key but put off choosing models', async ({ page }) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.saveKey('sk-e2e-key');
	await settings.closeModelsDialog();
});

Then(
	'above "Create comic" it says {string} with a {string} button',
	async ({ page }, line: string, button: string) => {
		const composer = new ComposerPage(page);
		const text = composer.dialog.getByText(line, { exact: true });
		await expect(text).toBeVisible();
		await expect(composer.dialog.getByRole('button', { name: button, exact: true })).toBeVisible();
		const [above, submit] = [await text.boundingBox(), await composer.submit.boundingBox()];
		expect(above!.y).toBeLessThan(submit!.y);
	},
);

Then(/^it no longer says (?:so|that something is missing)$/, async ({ page }) => {
	await expect(needs(page)).toHaveCount(0);
});

Given('I typed a story of 30 characters in "Source"', async ({ page }) => {
	expect(TYPED).toHaveLength(30);
	await typeInto(page, new ComposerPage(page).source, TYPED);
});

When('I press "Add key", save a key and then choose models', async ({ page }) => {
	const composer = new ComposerPage(page);
	await activate(page, composer.dialog.getByRole('button', { name: m.addKey(), exact: true }));
	const dialog = page.getByRole('dialog', { name: m.keyStepTitle(), exact: true });
	const key = dialog.getByLabel(m.byok(), { exact: true });
	await expect(dialog.getByRole('radio', { name: 'OpenAI', exact: true })).toBeFocused();
	await typeInto(page, key, 'sk-e2e-key');
	await page.keyboard.press('Enter');
	const settings = new SettingsPage(page);
	await expect(settings.modelsDialog).toBeVisible();
	await settings.chooseModels(MOCK_MODELS[0], MOCK_MODELS[1], settings.modelsDialog);
});

Then(
	'the dialogs are closed, focus is on "Create comic" and "Source" still holds my story',
	async ({ page }) => {
		const composer = new ComposerPage(page);
		await expect(page.getByRole('dialog')).toHaveCount(1);
		await expect(composer.submit).toBeFocused();
		await expect(composer.source).toHaveValue(TYPED);
	},
);
