import { m } from '#lib/paraglide/messages.js';
import { IMAGE_MODEL_KEY, TEXT_MODEL_KEY } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import {
	IMAGE_MODEL_COOKIE_NAME,
	KEY_COOKIE_NAME,
	TEXT_MODEL_COOKIE_NAME,
} from '#lib/utils/cookies.ts';
import { Given, Then, When } from '../../../../tests/e2e/bdd';
import { KEY_COPY } from '../../../../tests/e2e/keyCopy';
import { activate, chooseOption } from '../../../../tests/e2e/keyboard';
import { LandingPage } from '../../../(local)/test/utils/landingPage';
import { SETTINGS_COPY } from '../../../../tests/e2e/settingsCopy';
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

function modelsDialog(page: Page) {
	return page.getByRole('dialog', { name: KEY_COPY.modelsDialogTitle });
}

async function saveModelsInDialog(page: Page, textModel: string, imageModel: string) {
	const dialog = modelsDialog(page);
	await expect(dialog).toBeVisible();
	await chooseOption(
		page,
		dialog.getByRole('combobox', { name: SETTINGS_COPY.en.selectTextModel }),
		textModel,
	);
	await chooseOption(
		page,
		dialog.getByRole('combobox', { name: SETTINGS_COPY.en.selectImageModel }),
		imageModel,
	);
	await activate(page, dialog.getByRole('button', { name: KEY_COPY.saveModels }));
}

When('I save my OpenAI key there', async ({ page }) => {
	const settings = new CreatePage(page);
	await settings.submit();
	await expect(settings.successMessage).toBeVisible();
	await expect(modelsDialog(page)).toBeVisible();
});

When(
	'I save my OpenAI key there and save the models {string} and {string} in the dialog that opens',
	async ({ page }, textModel: string, imageModel: string) => {
		const settings = new CreatePage(page);
		await settings.submit();
		await expect(settings.successMessage).toBeVisible();
		await saveModelsInDialog(page, textModel, imageModel);
		await expect(modelsDialog(page)).toHaveCount(0);
	},
);

When('I close the models dialog with {string}', async ({ page }, label: string) => {
	await activate(page, modelsDialog(page).getByRole('button', { name: label, exact: true }));
	await expect(modelsDialog(page)).toHaveCount(0);
});

Given(
	'I saved my OpenAI key and the models {string} and {string}',
	async ({ context }, textModel: string, imageModel: string) => {
		const cookie = (name: string, value: string) => ({
			name,
			value,
			url: 'http://localhost:4173',
			httpOnly: true,
		});
		await context.addCookies([
			cookie(KEY_COOKIE_NAME, 'mock key'),
			cookie(TEXT_MODEL_COOKIE_NAME, textModel),
			cookie(IMAGE_MODEL_COOKIE_NAME, imageModel),
		]);
	},
);

When('I save my OpenAI key again on Settings', async ({ page }) => {
	const settings = await new CreatePage(page).goto();
	await settings.submit();
	await expect(settings.successMessage).toBeVisible();
});

When('I try to save an invalid OpenAI key there', async ({ page }) => {
	const settings = new CreatePage(page);
	await settings.submit('invalid key');
	await expect(settings.invalidKeyMessage).toBeVisible();
});

Then('no models dialog opens', async ({ page }) => {
	await expect(modelsDialog(page)).toHaveCount(0);
});

// The welcome section's key form is the library page's only way to a first key (REQ-480-1).
When('I save my OpenAI key in the welcome section', async ({ page }) => {
	await new LandingPage(page).saveKey();
	await expect(page.getByText(KEY_COPY.keySaved)).toBeVisible();
});

When(
	'I choose the models {string} and {string} in the dialog that opens and save them',
	async ({ page }, textModel: string, imageModel: string) => {
		await saveModelsInDialog(page, textModel, imageModel);
	},
);

Then('the dialog closes', async ({ page }) => {
	await expect(modelsDialog(page)).toHaveCount(0);
});

Then(
	'Settings shows the current models {string} and {string}',
	async ({ page }, textModel: string, imageModel: string) => {
		await new CreatePage(page).goto();
		const { heading, list } = currentModels(page);
		await expect(heading).toBeVisible();
		await expect(list.getByRole('listitem', { name: TEXT_MODEL_KEY })).toHaveText(textModel);
		await expect(list.getByRole('listitem', { name: IMAGE_MODEL_KEY })).toHaveText(imageModel);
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
