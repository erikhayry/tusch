import { m } from '#lib/paraglide/messages.js';
import { localizeHref, type Locale } from '#lib/paraglide/runtime.js';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { LandingPage } from '../../../(local)/test/utils/landingPage';
import { closeFailedGeneration } from '../../../../tests/e2e/aiFailures';
import { Given, Then, When } from '../../../../tests/e2e/bdd';
import { failedDialog } from '../../../../tests/e2e/generatingOverlay';
import { gotoHydrated } from '../../../../tests/e2e/gotoHydrated';
import { KEY_COPY } from '../../../../tests/e2e/keyCopy';
import { activate } from '../../../../tests/e2e/keyboard';
import { SETTINGS_COPY } from '../../../../tests/e2e/settingsCopy';
import { CreatePage } from '../utils/createPage';

const ORIGIN = 'http://localhost:4173';
const EARLIER_KEY = 'mock key';
/** The mock fails every request with this key, as OpenAI does for a revoked one. */
const REJECTED_KEY = 'mock-error:auth';
const LOCALES: Record<string, Locale> = { English: 'en', Swedish: 'sv-se' };

const keyCookie = async (context: BrowserContext) =>
	(await context.cookies()).find(({ name }) => name === KEY_COOKIE_NAME);

const keepKey = (context: BrowserContext, value: string) =>
	context.addCookies([{ name: KEY_COOKIE_NAME, value, url: ORIGIN, httpOnly: true }]);

const modelsDialog = (page: Page) => page.getByRole('dialog', { name: KEY_COPY.modelsDialogTitle });

Given('I have no OpenAI key saved', async ({ context }) => {
	expect(await keyCookie(context)).toBeUndefined();
});

Given('my browser has the key {string} from an earlier visit', async ({ context }, key: string) => {
	await keepKey(context, key);
});

Given('my browser has a key that OpenAI no longer accepts', async ({ context }) => {
	await keepKey(context, REJECTED_KEY);
});

/** Type the key into the form "where" says and submit it; returns the page's status text. */
async function saveKey(page: Page, key: string, where: string) {
	if (where === 'on Settings') {
		await new CreatePage(page).goto();
		await new CreatePage(page).submit(key);
	} else {
		const landing = await new LandingPage(page).goto();
		await expect(landing.welcomeHeading).toBeVisible();
		await landing.saveKey(key);
	}
	// Wait for the answer: a message, or the error alert for a provider failure.
	await expect(
		page
			.getByText(KEY_COPY.keySaved)
			.or(page.getByText(KEY_COPY.invalidKey))
			.or(page.getByTestId('error-test-id'))
			// A provider failure shows in the progress dialog (REQ-449).
			.or(failedDialog(page, m.generationFailedKeyTitle()))
			.filter({ visible: true })
			.first(),
	).toBeVisible();
}

When(
	/^I save the key "([^"]*)" (on Settings|in the welcome section)(, choosing models later)?$/,
	async ({ page, ctx }, key: string, where: string, later: string | undefined) => {
		ctx.url = key;
		await saveKey(page, key, where);
		if (later) {
			// The models dialog opens after a saved key and hides the page behind it.
			await activate(
				page,
				modelsDialog(page).getByRole('button', { name: KEY_COPY.later, exact: true }),
			);
			await expect(modelsDialog(page)).toHaveCount(0);
		}
	},
);

When(
	'I save the key {string} in the welcome section and close any dialog that opens',
	async ({ page, ctx }, key: string) => {
		await saveKey(page, key, 'in the welcome section');
		ctx.dialogOpened = false;
		// The dialog opens right after a saved key; an invalid one leaves the form, with no dialog.
		const welcome = new LandingPage(page).welcome;
		await expect(modelsDialog(page).or(welcome.getByText(KEY_COPY.invalidKey))).toBeVisible();
		if (await modelsDialog(page).isVisible()) {
			ctx.dialogOpened = true;
			await activate(
				page,
				modelsDialog(page).getByRole('button', { name: KEY_COPY.later, exact: true }),
			);
			await expect(modelsDialog(page)).toHaveCount(0);
		}
	},
);

// REQ-028

Then(
	"the key is saved in a cookie the page's scripts can't read",
	async ({ page, context, ctx }) => {
		await expect(page.getByText(KEY_COPY.keySaved)).toBeVisible();
		const cookie = await keyCookie(context);
		expect(decodeURIComponent(cookie?.value ?? '')).toBe(ctx.url);
		expect(cookie?.httpOnly).toBe(true);
	},
);

Then(
	/^I see "([^"]*)" and (no key is saved|my earlier key is still saved)$/,
	async ({ page, context }, message: string, saved: string) => {
		await expect(page.getByText(message).first()).toBeVisible();
		// A provider failure shows in a dialog that hides the form; close it to see the form.
		await closeFailedGeneration(page);
		await expect(page.getByRole('textbox', { name: KEY_COPY.keyLabel, exact: true })).toBeVisible();
		const cookie = await keyCookie(context);
		if (saved === 'no key is saved') {
			expect(cookie).toBeUndefined();
		} else {
			expect(decodeURIComponent(cookie?.value ?? '')).toBe(EARLIER_KEY);
		}
	},
);

// REQ-029

Then(
	'{string} is neither in the page nor in its readable cookies',
	async ({ page }, key: string) => {
		await expect(page.locator('main')).toBeVisible();
		expect(await page.content()).not.toContain(key);
		expect(await page.evaluate(() => document.cookie)).not.toContain(key);
	},
);

// REQ-031

// With no key the E2E server still lists the mock's models; only a rejected key gets none.
Then(
	/^I can enter a key and instructions there(, and the model lists are empty)?$/,
	async ({ page }, empty: string | undefined) => {
		const settings = new CreatePage(page);
		await expect(settings.keyInput).toBeVisible();
		await expect(settings.saveKeyButton).toBeVisible();
		await expect(settings.globalInstructionsInput).toHaveValue('');
		await expect(settings.saveGlobalInstructionsButton).toBeVisible();
		for (const select of [settings.modelsSelect, settings.imageModelSelect]) {
			await expect(select).toBeVisible();
			if (empty) {
				await expect(select.getByRole('option')).toHaveCount(0);
			}
		}
	},
);

// REQ-034

When('I follow its {string} link', async ({ page }, name: string) => {
	expect([m.settings(), m.back()]).toContain(name);
	await activate(page, page.getByRole('link', { name, exact: true }).first());
});

Then('I see a page titled {string}', async ({ page }, title: string) => {
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
	await expect(page).toHaveTitle(new RegExp(title));
});

Then('I see my library', async ({ page }) => {
	await expect(page).toHaveURL(/\/$/);
	await expect(new LandingPage(page).comicsHeading).toBeVisible();
});

// REQ-234-3

Then(
	/^the models dialog had opened, and the form gave way to "([^"]*)", focused, and a "([^"]*)" link$/,
	async ({ page, ctx }, message: string, link: string) => {
		expect(ctx.dialogOpened).toBe(true);
		const landing = new LandingPage(page);
		const status = landing.welcome.getByRole('status');
		await expect(status).toHaveText(message);
		// The form's button is gone, so closing the dialog hands focus to the status (#480).
		await expect(status).toBeFocused();
		await expect(landing.welcome.getByRole('link', { name: link })).toBeVisible();
		await expect(landing.keyInput).toBeHidden();
	},
);

Then(
	/^no dialog had opened, and the welcome section says "([^"]*)" under its key field$/,
	async ({ page, ctx }, message: string) => {
		expect(ctx.dialogOpened).toBe(false);
		const landing = new LandingPage(page);
		const shown = landing.welcome.getByText(message);
		await expect(shown).toBeVisible();
		await expect(landing.keyInput).toBeVisible();
		const [shownBox, inputBox] = [await shown.boundingBox(), await landing.keyInput.boundingBox()];
		expect(shownBox?.y).toBeGreaterThan(inputBox?.y ?? Infinity);
	},
);

// REQ-234-4

Then(
	/^the key card's badge reads "([^"]*)", (with no word of a saved key|and "[^"]*" sits above an empty key field|and it says "[^"]*")$/,
	async ({ page }, badge: string, helper: string) => {
		const settings = new CreatePage(page);
		await expect(settings.keyBadge).toHaveText(badge);
		if (helper.startsWith('with no word')) {
			await expect(settings.keyInput).toBeVisible();
			await expect(settings.keyStatus).toHaveCount(0);
			return;
		}
		const helperText = page.getByText(helper.split('"')[1] ?? '');
		await expect(helperText).toBeVisible();
		if (helper.startsWith('and it says')) {
			// Right after saving, the form shows the saved message in place of the key field.
			return;
		}
		await expect(settings.keyInput).toHaveValue('');
		const helperBox = await helperText.boundingBox();
		const inputBox = await settings.keyInput.boundingBox();
		expect(helperBox?.y).toBeLessThan(inputBox?.y ?? 0);
	},
);

// REQ-234-5

When(/^I open Settings in (English|Swedish)$/, async ({ page }, language: string) => {
	await gotoHydrated(page, localizeHref('/settings', { locale: LOCALES[language] }));
});

Then(
	/^Settings shows its plain labels in (English|Swedish), (with|without) "([^"]*)"$/,
	async ({ page }, language: string, hint: string, english: string) => {
		const locale = LOCALES[language] ?? 'en';
		const copy = SETTINGS_COPY[locale];
		const options = { locale };
		expect(english).toBe(SETTINGS_COPY.en.noKeyModelsHint);
		await expect(page.getByRole('heading', { name: copy.keyCardTitle })).toBeVisible();
		const keyField = page.getByRole('textbox', { name: copy.byok, exact: true });
		await expect(keyField).toHaveAttribute('placeholder', 'sk-…');
		await expect(page.getByText(m.keyHint({}, options))).toBeVisible();
		await expect(page.getByRole('button', { name: m.add({}, options) })).toBeVisible();
		await expect(page.getByRole('heading', { name: m.config({}, options) })).toBeVisible();
		const models = page.getByTestId('configform-test-id');
		const textModel = models.getByRole('combobox', { name: copy.selectTextModel });
		const imageModel = models.getByRole('combobox', { name: copy.selectImageModel });
		// Without a key each select is described by the no-key hint instead (REQ-300-1).
		await expect(textModel).toBeVisible();
		await expect(imageModel).toBeVisible();
		await expect(models.getByText(copy.textModelHelp)).toBeVisible();
		await expect(models.getByText(copy.imageModelHelp)).toBeVisible();
		await expect(models.getByRole('button', { name: m.saveConfig({}, options) })).toBeVisible();
		const instructions = page.getByRole('textbox', { name: copy.globalInstructionsLabel });
		await expect(instructions).toHaveAttribute('placeholder', copy.globalInstructionsPlaceholder);
		await expect(instructions).toHaveAccessibleDescription(
			new RegExp(`${copy.globalInstructionsHint}.*${copy.count(0)}`),
		);
		await expect(page.getByRole('button', { name: copy.saveGlobalInstructions })).toBeVisible();
		await expect(page.getByText(copy.noKeyModelsHint)).toHaveCount(hint === 'with' ? 1 : 0);
	},
);

Then(
	/^Settings says "([^"]*)" and no longer "([^"]*)"$/,
	async ({ page }, saved: string, hint: string) => {
		await expect(page.getByRole('status').filter({ hasText: saved })).toBeVisible();
		await expect(page.getByText(hint)).toHaveCount(0);
	},
);
