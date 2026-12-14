import { m } from '#lib/paraglide/messages.js';
import { IMAGE_MODEL_COOKIE_NAME, TEXT_MODEL_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { expect, type Page } from '@playwright/test';
import { addPanelThroughPopup } from '../../../../tests/e2e/addPanel';
import { comicFrom, Given, Then, When } from '../../../../tests/e2e/bdd';
import { deleteCover } from '../../../../tests/e2e/cover';
import { gotoHydrated } from '../../../../tests/e2e/gotoHydrated';
import { saveGlobalInstructions } from '../../../../tests/e2e/globalInstructions';
import { activate, chooseOption, typeInto } from '../../../../tests/e2e/keyboard';
import { KEY_COPY } from '../../../../tests/e2e/keyCopy';
import { SETTINGS_COPY } from '../../../../tests/e2e/settingsCopy';
import { CreatePage as SettingsPage } from '../utils/createPage';
import { CreatePage } from '../../../(local)/comic/create/test/utils/createPage';

const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

/** Every stored comic, as the app keeps them in localStorage. */
const storedComics = (page: Page) => page.evaluate(() => localStorage.getItem('comics_db'));

// REQ-030

When(
	'I save the models {string} and {string} on Settings',
	async ({ page }, textModel: string, imageModel: string) => {
		const settings = await new SettingsPage(page).goto();
		await chooseOption(page, settings.modelsSelect, textModel);
		await chooseOption(page, settings.imageModelSelect, imageModel);
		await activate(page, settings.saveModelsButton);
		await expect(settings.currentModel).toHaveText(textModel);
	},
);

Then(
	'its model selects show {string} and {string}, kept in cookies',
	async ({ page, context }, textModel: string, imageModel: string) => {
		const settings = new SettingsPage(page);
		await expect(settings.modelsSelect).toHaveValue(textModel);
		await expect(settings.imageModelSelect).toHaveValue(imageModel);
		const cookies = await context.cookies();
		const value = (name: string) => cookies.find((cookie) => cookie.name === name)?.value;
		expect(value(TEXT_MODEL_COOKIE_NAME)).toBe(textModel);
		expect(value(IMAGE_MODEL_COOKIE_NAME)).toBe(imageModel);
	},
);

// REQ-300-1

Then(
	/^the model selects and "([^"]*)" are (enabled|disabled, described by "[^"]*", and Tab passes them by)$/,
	async ({ page }, saveModels: string, state: string) => {
		expect(saveModels).toBe(KEY_COPY.saveModels);
		const settings = new SettingsPage(page);
		const controls = [settings.modelsSelect, settings.imageModelSelect, settings.saveModelsButton];
		if (state === 'enabled') {
			for (const control of controls) {
				await expect(control).toBeEnabled();
			}
			return;
		}
		const hint = state.split('"')[1] ?? '';
		for (const control of controls) {
			await expect(control).toBeDisabled();
		}
		for (const select of [settings.modelsSelect, settings.imageModelSelect]) {
			await expect(select).toHaveAccessibleDescription(new RegExp(hint));
		}
		await settings.keyInput.focus();
		for (let presses = 0; presses < 6; presses++) {
			await page.keyboard.press('Tab');
			for (const control of controls) {
				await expect(control).not.toBeFocused();
			}
		}
	},
);

// REQ-050

Given('I saved the global instructions {string}', async ({ page }, text: string) => {
	await saveGlobalInstructions(page, text);
});

When(
	'I save the global instructions {string} and reload Settings',
	async ({ page, ctx }, text: string) => {
		ctx.url = await new SettingsPage(page).globalInstructionsInput.inputValue();
		const settings = await new SettingsPage(page).goto();
		await settings.saveGlobalInstructions(text);
		await expect(
			page.getByRole('status').filter({ hasText: m.globalInstructionsSaved() }),
		).toBeVisible();
		await settings.goto();
	},
);

Then(
	'the field {string} shows {string}, kept only in my browser',
	async ({ page, context, ctx }, label: string, text: string) => {
		expect(label).toBe(SETTINGS_COPY.en.globalInstructionsLabel);
		await expect(page.getByRole('textbox', { name: label })).toHaveValue(text);
		const stored = await page.evaluate(() => Object.values(localStorage).join('\n'));
		const cookies = JSON.stringify(await context.cookies());
		// Saving replaces the earlier instructions; an empty field clears them.
		if (ctx.url && ctx.url !== text) {
			expect(stored).not.toContain(ctx.url);
		}
		if (text) {
			expect(stored).toContain(text);
			expect(cookies).not.toContain(text);
		}
	},
);

// REQ-051

When(
	/^I (make another comic from an article|remove its cover and add a new one|add an image to its panel 1|add a panel before its panel 1)$/,
	async ({ page, ctx }, generation: string) => {
		const comic = comicFrom(ctx);
		if (generation.startsWith('make another comic')) {
			const create = await new CreatePage(page).goto();
			ctx.url = (await storedComics(page)) ?? '';
			await create.fillUrl('https://example.com/article');
			await create.submit();
			return;
		}
		if (generation.startsWith('remove its cover')) {
			await gotoHydrated(page, `/comic/${comic.id}`);
			await deleteCover(page);
			ctx.url = (await storedComics(page)) ?? '';
			await activate(page, page.getByRole('button', { name: m.addCover() }));
			return;
		}
		await gotoHydrated(page, `/comic/${comic.id}/${comic.panels[0]?.id}`);
		ctx.url = (await storedComics(page)) ?? '';
		if (generation.startsWith('add an image')) {
			await activate(page, page.getByRole('button', { name: m.addImage() }));
		} else {
			await addPanelThroughPopup(
				page,
				page.getByRole('button', { name: m.addPanelBefore({ number: 1 }) }),
			);
		}
	},
);

Then(/^the AI says "([^"]*)" and nothing is added$/, async ({ page, ctx }, message: string) => {
	// A failed generation shows its message in a dialog, or for an inserted panel in the alert.
	await expect(
		page.getByRole('dialog').or(page.getByTestId('error-test-id')).filter({ hasText: message }),
	).toBeVisible();
	expect(await storedComics(page)).toBe(ctx.url);
});

Then('the comic is made as usual', async ({ page }) => {
	await expect(page).toHaveURL(COMIC_URL);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

// REQ-052

When('I try to save 1001 characters of global instructions', async ({ page }) => {
	// The field must accept the 1001st character, so the error comes from validation.
	await new SettingsPage(page).saveGlobalInstructions('x'.repeat(1001));
});

Then(
	/^I see "([^"]*)" and after a reload the field still shows "([^"]*)"$/,
	async ({ page }, message: string, text: string) => {
		const settings = new SettingsPage(page);
		expect(message).toBe(m.globalInstructionsTooLong());
		await expect(settings.error).toContainText(message);
		await settings.goto();
		await expect(settings.globalInstructionsInput).toHaveValue(text);
	},
);

// REQ-300-2

Then(
	'the counter under the field reads {string}, describes the field and is no live region',
	async ({ page }, count: string) => {
		const settings = new SettingsPage(page);
		await expect(settings.globalInstructionsCount).toHaveText(count);
		await expect(settings.globalInstructionsInput).toHaveAccessibleDescription(new RegExp(count));
		// Neither the counter nor an ancestor announces changes (the saved status is separate).
		const live = await settings.globalInstructionsCount.evaluate(
			(el) => el.closest('[aria-live], [role="status"], [role="alert"], output') !== null,
		);
		expect(live).toBe(false);
	},
);

When(/^I type (\d+) characters into the field$/, async ({ page, ctx }, count: number) => {
	const settings = new SettingsPage(page);
	ctx.url = await settings.globalInstructionsCount.evaluate((el) => getComputedStyle(el).color);
	await typeInto(page, settings.globalInstructionsInput, 'x'.repeat(Number(count)));
});

Then(
	/^the counter reads "([^"]*)"( in the danger colour)?$/,
	async ({ page, ctx }, count: string, danger: string | undefined) => {
		const counter = new SettingsPage(page).globalInstructionsCount;
		await expect(counter).toHaveText(count);
		if (!danger) {
			return;
		}
		const destructive = await page.evaluate(() => {
			const probe = document.createElement('span');
			probe.style.color = 'var(--destructive)';
			document.body.append(probe);
			const color = getComputedStyle(probe).color;
			probe.remove();
			return color;
		});
		expect(destructive).not.toBe(ctx.url);
		await expect.poll(() => counter.evaluate((el) => getComputedStyle(el).color)).toBe(destructive);
	},
);

Then('pressing {string} shows {string}', async ({ page }, button: string, message: string) => {
	const settings = new SettingsPage(page);
	expect(button).toBe(SETTINGS_COPY.en.saveGlobalInstructions);
	await activate(page, settings.saveGlobalInstructionsButton);
	await expect(settings.error).toContainText(message);
});
