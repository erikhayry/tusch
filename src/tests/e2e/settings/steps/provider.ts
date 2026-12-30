// Choosing whose key makes the comics (#60). The mock serves Google's models for a Google key
// only, so a comic made with them proves the provider reached the server.
import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { MOCK_GOOGLE_MODELS, MOCK_MODELS } from '#lib/server/ai/mock/responses.ts';
import { Given, Then, When } from '../../bdd';
import { failComic } from '../../composer/steps/failures';
import { activate, tabTo } from '../../keyboard';
import { FirstRunPage } from '../../library/pages/firstRunPage';
import { LibraryPage } from '../../library/pages/libraryPage';
import { stored } from '../../panelImages';
import { STORY } from '../../steps/comics';
import { SettingsPage } from '../pages/settingsPage';
import { expectKeySaved } from './key';

const GOOGLE = 'Google';
/** A key the mock accepts. */
const GOOGLE_KEY = 'AIza-my-key';

export async function saveGoogleKey(page: Page, key = GOOGLE_KEY) {
	const settings = new SettingsPage(page);
	await settings.choose('Provider', GOOGLE);
	await settings.saveKey(key);
	return settings;
}

/** The models offered by a picker, opened and closed again by keyboard. */
async function offered(page: Page, kind: 'text' | 'image') {
	await tabTo(page, new SettingsPage(page).picker(kind));
	await page.keyboard.press('Enter');
	await expect(page.getByRole('option').first()).toBeVisible();
	const names = await page.getByRole('option').allInnerTexts();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('option')).toHaveCount(0);
	return names.map((name) => name.trim());
}

// REQ-60-1

Then(
	'I see a {string} group with {string} and {string}, and {string} is chosen',
	async ({ page, ctx }, group: string, first: string, second: string, chosen: string) => {
		expect(group).toBe(m.providerGroup());
		ctx.group = 'Provider';
		const settings = new SettingsPage(page);
		await expect(settings.choiceGroup('Provider').getByRole('radio')).toHaveText([first, second]);
		await expect(settings.choice('Provider', chosen)).toHaveAttribute('aria-checked', 'true');
	},
);

Then('the key hint names {string}', async ({ page }, address: string) => {
	const settings = new SettingsPage(page);
	await expect(settings.keyInput).toHaveAccessibleDescription(
		new RegExp(address.replaceAll('.', '\\.')),
	);
});

// REQ-60-2

When(
	/^I choose "Google" as the provider and save the key "([^"]*)" (on Settings|in the welcome section)$/,
	async ({ page, ctx }, key: string, where: string) => {
		ctx.key = key;
		if (where === 'on Settings') {
			await new SettingsPage(page).goto();
			await saveGoogleKey(page, key);
			return;
		}
		await new LibraryPage(page).goto();
		const firstRun = new FirstRunPage(page);
		await activate(page, firstRun.makeWithAi);
		await new SettingsPage(page).choose('Provider', GOOGLE);
		await firstRun.enterKey(key);
	},
);

Then(
	"the key is saved in a cookie the page's scripts can't read, and {string} is still chosen after a reload",
	async ({ page, context, ctx }, provider: string) => {
		await expectKeySaved(page, context, ctx);
		const settings = new SettingsPage(page);
		await settings.goto();
		await expect(settings.choice('Provider', provider)).toHaveAttribute('aria-checked', 'true');
	},
);

// REQ-60-3

When(
	'I choose {string} as the provider, save my Google key and save the models {string} and {string} in the dialog that opens',
	async ({ page }, provider: string, text: string, image: string) => {
		expect(provider).toBe(GOOGLE);
		const settings = await saveGoogleKey(page);
		await settings.chooseModels(text, image, settings.modelsDialog);
		await expect(settings.modelsDialog).toHaveCount(0);
	},
);

Then('the pickers offer no OpenAI models', async ({ page }) => {
	const names = [...(await offered(page, 'text')), ...(await offered(page, 'image'))];
	expect(names).toEqual([...MOCK_GOOGLE_MODELS]);
});

// REQ-60-4

When(
	'I choose {string} as the provider and save my Google key on Settings',
	async ({ page }, provider: string) => {
		expect(provider).toBe(GOOGLE);
		await saveGoogleKey(page);
	},
);

Then("the models dialog opens with Google's models", async ({ page }) => {
	const settings = new SettingsPage(page);
	await expect(settings.modelsDialog).toBeVisible();
	const picker = settings.picker('text', settings.modelsDialog);
	await expect(picker).toHaveText(m.chooseModel());
	await tabTo(page, picker);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('option')).toHaveText([MOCK_GOOGLE_MODELS[0]]);
	await expect(page.getByRole('option', { name: MOCK_MODELS[0] })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(settings.modelsDialog).toBeVisible();
});

// REQ-60-5, REQ-60-6

Given(
	'I saved my Google key and the models {string} and {string}',
	async ({ page }, text: string, image: string) => {
		await new SettingsPage(page).goto();
		const settings = await saveGoogleKey(page);
		await settings.chooseModels(text, image, settings.modelsDialog);
		await expect(settings.modelsDialog).toHaveCount(0);
	},
);

Then('the comic is made as usual, and its cover picture is drawn', async ({ page, ctx }) => {
	await expect.poll(async () => (await stored(page, ctx)).cover, { timeout: 30_000 }).toBeDefined();
	expect((await stored(page, ctx)).panels.length).toBeGreaterThan(0);
});

When('making a comic from {string} fails', async ({ page, ctx }, marker: string) => {
	await failComic(page, ctx, { source: `${STORY} ${marker}` });
});
