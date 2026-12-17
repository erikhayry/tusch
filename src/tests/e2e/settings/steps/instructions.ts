import { expect } from '@playwright/test';
import { GLOBAL_INSTRUCTIONS_STORAGE_KEY } from '#lib/features/settings/contracts/global-instructions.ts';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { ARTICLE, submitComic } from '../../createdComic';
import { activate, tabTo } from '../../keyboard';
import { startImage } from '../../panelImages';
import { storedComics } from '../../storage';
import { SettingsPage } from '../pages/settingsPage';

/**
 * Replaces the field's text by keyboard. A long text is inserted in one go, as a paste
 * would, so a thousand characters don't take a thousand key presses.
 */
async function typeLong(settings: SettingsPage, text: string) {
	const { page } = settings;
	await tabTo(page, settings.instructionsField);
	await page.keyboard.press('ControlOrMeta+A');
	await page.keyboard.press('Backspace');
	await page.keyboard.insertText(text);
}

const counter = (settings: SettingsPage, text: string) =>
	settings.instructionsGroup.getByText(text, { exact: true });

// REQ-050

Given('I saved the global instructions {string}', async ({ page }, text: string) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.saveInstructions(text);
});

When(
	'I save the global instructions {string} and reload Settings',
	async ({ page }, text: string) => {
		const settings = new SettingsPage(page);
		await settings.saveInstructions(text);
		await page.reload();
		await settings.loaded();
	},
);

Then(
	'the field {string} shows {string}, kept only in my browser',
	async ({ page, context }, label: string, text: string) => {
		expect(label).toBe(m.globalInstructionsLabel());
		const settings = new SettingsPage(page);
		await expect(settings.instructionsField).toHaveValue(text);
		const stored = await page.evaluate(
			(key) => localStorage.getItem(key),
			GLOBAL_INSTRUCTIONS_STORAGE_KEY,
		);
		// Saving an empty field clears them.
		expect(stored).toBe(text === '' ? null : text);
		const cookies = await context.cookies();
		expect(cookies.filter(({ value }) => text !== '' && value.includes(text))).toEqual([]);
	},
);

// REQ-052

When('I try to save {int} characters of global instructions', async ({ page }, count: number) => {
	const settings = new SettingsPage(page);
	await typeLong(settings, 'x'.repeat(count));
	await activate(page, settings.saveInstructionsButton);
});

Then(
	'I see {string} and after a reload the field still shows {string}',
	async ({ page }, error: string, text: string) => {
		expect(error).toBe(m.globalInstructionsTooLong());
		const settings = new SettingsPage(page);
		await expect(settings.instructionsField).toHaveAccessibleDescription(new RegExp(error));
		await page.reload();
		await settings.loaded();
		await expect(settings.instructionsField).toHaveValue(text);
	},
);

// REQ-300-2

Then(
	'the counter under the field reads {string}, describes the field and is no live region',
	async ({ page }, reading: string) => {
		const settings = new SettingsPage(page);
		await expect(counter(settings, reading)).toBeVisible();
		await expect(settings.instructionsField).toHaveAccessibleDescription(new RegExp(`${reading}$`));
		const live = await counter(settings, reading).evaluate(
			(element) => element.closest('[aria-live], [role="status"], [role="alert"]') !== null,
		);
		expect(live, 'the counter is in no live region').toBe(false);
	},
);

When('I type {int} characters into the field', async ({ page }, count: number) => {
	await typeLong(new SettingsPage(page), 'y'.repeat(count));
});

Then('the counter reads {string}', async ({ page }, reading: string) => {
	await expect(counter(new SettingsPage(page), reading)).toBeVisible();
});

Then('the counter reads {string} in the danger colour', async ({ page }, reading: string) => {
	const settings = new SettingsPage(page);
	const shown = counter(settings, reading);
	await expect(shown).toBeVisible();
	const [colour, danger] = await shown.evaluate((element) => {
		const probe = document.createElement('span');
		probe.style.color = 'var(--danger)';
		element.parentElement?.append(probe);
		const read = [getComputedStyle(element).color, getComputedStyle(probe).color];
		probe.remove();
		return read;
	});
	expect(colour).toBe(danger);
});

Then('pressing {string} shows {string}', async ({ page }, button: string, error: string) => {
	expect(button).toBe(m.saveGlobalInstructions());
	expect(error).toBe(m.globalInstructionsTooLong());
	const settings = new SettingsPage(page);
	await activate(page, settings.saveInstructionsButton);
	await expect(settings.instructionsField).toHaveAccessibleDescription(new RegExp(error));
});

// REQ-051

When('I make another comic from an article', async ({ page }) => {
	await submitComic(page, { source: ARTICLE });
});

When('I add an image to its panel 1', async ({ page, ctx }) => {
	await startImage(page, ctx, {});
});

Then('the AI says {string} and nothing is added', async ({ page }, message: string) => {
	await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
	expect(await storedComics(page)).toHaveLength(1);
});

Then('the comic is made as usual', async ({ page, ctx }) => {
	await expect(page).toHaveURL(/\/comic\//);
	expect(page.url()).not.toBe(ctx.comicUrl);
	await expect.poll(async () => (await storedComics(page)).length).toBe(2);
});
