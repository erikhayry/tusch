import { m } from '#lib/paraglide/messages.js';
import { IMAGE_MODEL_KEY, TEXT_MODEL_KEY } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from '../../../../tests/e2e/bdd';
import { activate, chooseOption } from '../../../../tests/e2e/keyboard';
import { CreatePage } from '../utils/createPage';

function currentModels(page: Page) {
	return {
		heading: page.getByRole('heading', { name: m.currentConfig() }),
		list: page.getByRole('list', { name: m.currentConfig() }),
	};
}

// A fresh context has no key cookie, so Settings opens as for a first-time user.
async function openWithoutKey(page: Page) {
	const settings = await new CreatePage(page).goto();
	await expect(settings.modelsSelect).toBeDisabled();
}

When('I open Settings before saving an OpenAI key', async ({ page }) => {
	await openWithoutKey(page);
});

Given("I'm on Settings before saving an OpenAI key", async ({ page }) => {
	await openWithoutKey(page);
	await expect(currentModels(page).heading).toHaveCount(0);
	// A reload would drop this mark, so the last step can tell the page stayed put.
	await page.evaluate(() => document.documentElement.setAttribute('data-before-save', ''));
});

When(
	'I save my OpenAI key there and save the models {string} and {string}',
	async ({ page }, textModel: string, imageModel: string) => {
		const settings = new CreatePage(page);
		await settings.submit();
		await expect(settings.successMessage).toBeVisible();
		await expect(currentModels(page).heading).toHaveCount(0);
		await chooseOption(page, settings.modelsSelect, textModel);
		await chooseOption(page, settings.imageModelSelect, imageModel);
		await activate(page, settings.saveModelsButton);
	},
);

Then('I see no current models heading or list', async ({ page }) => {
	const { heading, list } = currentModels(page);
	await expect(page.getByRole('heading', { name: m.config() })).toBeVisible();
	await expect(heading).toHaveCount(0);
	await expect(list).toHaveCount(0);
});

Then(
	'I see the current models {string} and {string}, without a reload',
	async ({ page }, textModel: string, imageModel: string) => {
		const { heading, list } = currentModels(page);
		await expect(heading).toBeVisible();
		await expect(list.getByRole('listitem', { name: TEXT_MODEL_KEY })).toHaveText(textModel);
		await expect(list.getByRole('listitem', { name: IMAGE_MODEL_KEY })).toHaveText(imageModel);
		await expect(page.locator('html')).toHaveAttribute('data-before-save', '');
	},
);
