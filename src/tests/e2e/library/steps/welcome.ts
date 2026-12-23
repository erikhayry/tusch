import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { ComposerPage } from '../../composer/pages/composerPage';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { VIEWS } from '../../views';
import { FirstRunPage } from '../pages/firstRunPage';
import { LibraryPage } from '../pages/libraryPage';

/** A key the mock accepts. */
const KEY = 'sk-my-key';

// REQ-234-1

Then(
	'the welcome section offers {string} and {string}, with equal weight',
	async ({ page }, ai: string, write: string) => {
		expect([ai, write]).toEqual([m.makeWithAi(), m.writeYourself()]);
		const firstRun = new FirstRunPage(page);
		await expect(firstRun.makeWithAi).toBeVisible();
		await expect(firstRun.writeYourself).toBeVisible();
		// The same size and the same look: neither is the lesser choice.
		const look = (element: Element) => {
			const style = getComputedStyle(element);
			return [style.backgroundColor, style.color, style.fontWeight, style.fontSize];
		};
		expect(await firstRun.makeWithAi.evaluate(look)).toEqual(
			await firstRun.writeYourself.evaluate(look),
		);
		const [aiBox, writeBox] = [
			await firstRun.makeWithAi.boundingBox(),
			await firstRun.writeYourself.boundingBox(),
		];
		expect(Math.round(aiBox?.width ?? 0)).toBe(Math.round(writeBox?.width ?? -1));
		expect(Math.round(aiBox?.height ?? 0)).toBe(Math.round(writeBox?.height ?? -1));
	},
);

Then('neither opens Settings', async ({ page }) => {
	const firstRun = new FirstRunPage(page);
	// The key step opens in place, on the Library.
	await activate(page, firstRun.makeWithAi);
	await expect(firstRun.keyInput).toBeFocused();
	await expect(page).toHaveURL((url) => url.pathname === VIEWS.library);
	await activate(page, firstRun.writeYourself);
	await expect(page).toHaveURL((url) => url.pathname === VIEWS.composer);
});

// REQ-234-2

Then('I see no welcome section', async ({ page }) => {
	await expect(new LibraryPage(page).heading).toBeVisible();
	await expect(new FirstRunPage(page).section).toHaveCount(0);
});

// REQ-234-3

When(
	'I choose {string} in my empty library, save the key {string} and close any dialog that opens',
	async ({ page, ctx }, choice: string, key: string) => {
		expect(choice).toBe(m.makeWithAi());
		await new LibraryPage(page).goto();
		const firstRun = new FirstRunPage(page);
		await firstRun.saveKey(key);
		const error = firstRun.section.getByText(m.invalidKey({ provider: 'OpenAI' }), { exact: true });
		await expect(firstRun.modelsDialog.or(error)).toBeVisible();
		ctx.modelsDialogOpened = await firstRun.modelsDialog.isVisible();
		if (ctx.modelsDialogOpened) {
			await activate(
				page,
				firstRun.modelsDialog.getByRole('button', { name: m.later(), exact: true }),
			);
		}
	},
);

Then(
	'the models dialog had opened, and the composer opens with focus in the source field',
	async ({ page, ctx }) => {
		expect(ctx.modelsDialogOpened).toBe(true);
		await expect(page).toHaveURL((url) => url.pathname === VIEWS.composer);
		await expect(new ComposerPage(page).source).toBeFocused();
	},
);

Then(
	/^no dialog had opened, and the key step says "([^"]*)" under its key field$/,
	async ({ page, ctx }, message: string) => {
		expect(ctx.modelsDialogOpened).toBe(false);
		const firstRun = new FirstRunPage(page);
		const shown = firstRun.section.getByText(message, { exact: true });
		await expect(shown).toBeVisible();
		await expect(firstRun.keyInput).toHaveAccessibleDescription(new RegExp(message));
		const [shownBox, inputBox] = [await shown.boundingBox(), await firstRun.keyInput.boundingBox()];
		expect(shownBox?.y).toBeGreaterThan(inputBox?.y ?? Infinity);
		await expect(page).toHaveURL((url) => url.pathname === VIEWS.library);
	},
);

// REQ-480-1

When('I save my OpenAI key in the welcome section', async ({ page }) => {
	const firstRun = new FirstRunPage(page);
	await firstRun.saveKey(KEY);
	await expect(firstRun.modelsDialog).toBeVisible();
});

When(
	'I choose the models {string} and {string} in the dialog that opens and save them',
	async ({ page }, text: string, image: string) => {
		const settings = new SettingsPage(page);
		await settings.chooseModels(text, image, settings.modelsDialog);
	},
);

Then('the dialog closes', async ({ page }) => {
	await expect(new FirstRunPage(page).modelsDialog).toHaveCount(0);
});

Then(
	'Settings shows the current models {string} and {string}',
	async ({ page }, text: string, image: string) => {
		const settings = new SettingsPage(page);
		await settings.goto();
		await expect(settings.picker('text')).toHaveText(text);
		await expect(settings.picker('image')).toHaveText(image);
	},
);

// REQ-532-2

Then(
	'{string} is a heading one level below {string}, shown above it',
	async ({ page }, welcome: string, yourComics: string) => {
		const main = page.getByRole('heading', { name: yourComics, level: 1, exact: true });
		const section = page.getByRole('heading', { name: welcome, level: 2, exact: true });
		await expect(main).toBeVisible();
		await expect(section).toBeVisible();
		const [sectionBox, mainBox] = [await section.boundingBox(), await main.boundingBox()];
		expect(sectionBox?.y).toBeLessThan(mainBox?.y ?? -Infinity);
	},
);
