import { m } from '#lib/paraglide/messages.js';
import { type BrowserContext, expect, type Page } from '@playwright/test';
import { type Ctx, Given, Then, When } from '../../bdd';
import { activate, tabTo } from '../../keyboard';
import { FirstRunPage } from '../../library/pages/firstRunPage';
import { LibraryPage } from '../../library/pages/libraryPage';
import { HeaderPage } from '../../app/pages/headerPage';
import { VIEWS } from '../../views';
import { keepKey, keyCookie, SettingsPage } from '../pages/settingsPage';

/** The key "I saved my OpenAI key" saves. */
const EARLIER_KEY = 'sk-earlier-key';
/** The mock rejects any key containing "invalid", as OpenAI does a revoked one. */
const REJECTED_KEY = 'sk-invalid-earlier-key';

Given(/^I have no (?:OpenAI|API) key saved$/, async ({ context }) => {
	expect(await keyCookie(context)).toBeUndefined();
});

Given('I saved my OpenAI key', async ({ page }) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.saveKey(EARLIER_KEY);
	await settings.closeModelsDialog();
});

Given('my browser has the key {string} from an earlier visit', async ({ context }, key: string) => {
	await keepKey(context, key);
});

Given('my browser has a key that OpenAI no longer accepts', async ({ context }) => {
	await keepKey(context, REJECTED_KEY);
});

// The first run's key step is the same form, on the empty Library (REQ-234-3).
When('I save the key {string} in the welcome section', async ({ page, ctx }, key: string) => {
	ctx.key = key;
	await new LibraryPage(page).goto();
	await new FirstRunPage(page).saveKey(key);
});

When(
	/^I save the key "([^"]*)" on Settings(, choosing models later)?$/,
	async ({ page, ctx }, key: string, later: string | undefined) => {
		ctx.key = key;
		const settings = new SettingsPage(page);
		if (!page.url().endsWith(VIEWS.settings)) {
			await settings.goto();
		}
		await settings.saveKey(key);
		if (later) {
			await settings.closeModelsDialog();
		}
	},
);

When('I go to my library', async ({ page }) => {
	// By the header's link, or the editor's left panel's (#794), as a user goes; the app stays loaded.
	const link = page.getByRole('link', { name: m.library(), exact: true });
	if (await link.isVisible()) {
		await activate(page, link);
		await expect(new LibraryPage(page).heading).toBeVisible();
		return;
	}
	await new LibraryPage(page).goto();
});

When('I go to Settings', async ({ page }) => {
	await new SettingsPage(page).goto();
});

When('I reload the page', async ({ page }) => {
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toHaveCount(1);
});

// REQ-028

/** Where the key was typed: Settings' key group, or the first run's key step. */
function keyForm(page: Page) {
	return new URL(page.url()).pathname === VIEWS.settings
		? new SettingsPage(page).keyGroup
		: new FirstRunPage(page).section;
}

export async function expectKeySaved(page: Page, context: BrowserContext, ctx: Ctx) {
	await expect(keyForm(page).getByRole('status').filter({ hasText: m.keyAdded() })).toBeVisible();
	const cookie = await keyCookie(context);
	expect(decodeURIComponent(cookie?.value ?? '')).toBe(ctx.key);
	expect(cookie?.httpOnly).toBe(true);
	expect(await page.evaluate(() => document.cookie)).not.toContain(ctx.key ?? '?');
}

Then(
	"the key is saved in a cookie the page's scripts can't read",
	async ({ page, context, ctx }) => {
		await expectKeySaved(page, context, ctx);
	},
);

Then(
	/^I see "([^"]*)" and (no key is saved|my earlier key is still saved)$/,
	async ({ page, context }, message: string, saved: string) => {
		await expect(keyForm(page).getByText(message, { exact: true })).toBeVisible();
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
		await expect(page.getByRole('main')).toBeVisible();
		expect(await page.content()).not.toContain(key);
		expect(await page.evaluate(() => document.cookie)).not.toContain(key);
	},
);

// REQ-034

When("I follow {string} in my library's side panel", async ({ page }, label: string) => {
	expect(label).toBe(m.settings());
	await activate(page, new LibraryPage(page).side.getByRole('link', { name: label, exact: true }));
});

When('I follow {string} in the header', async ({ page }, label: string) => {
	await activate(page, new HeaderPage(page).navLink(label));
});

Then('I see a page titled {string}', async ({ page }, title: string) => {
	await expect(page).toHaveURL((url) => url.pathname === VIEWS.settings);
	await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
	await expect(page).toHaveTitle(new RegExp(title));
});

Then('I see my library', async ({ page }) => {
	await expect(page).toHaveURL((url) => url.pathname === VIEWS.library);
	await expect(new LibraryPage(page).heading).toBeVisible();
});

// REQ-234-4

Then(
	/^the key card's badge reads "([^"]*)", (with no word of a saved key|and "[^"]*" sits above an empty key field|and it says "[^"]*")$/,
	async ({ page }, badge: string, helper: string) => {
		const quoted = helper.split('"')[1];
		const above = helper.endsWith('an empty key field') ? quoted : undefined;
		const settings = new SettingsPage(page);
		await expect(settings.keyGroup.getByText(badge, { exact: true })).toBeVisible();
		if (helper.startsWith('with no word')) {
			await expect(settings.keyInput).toBeVisible();
			await expect(settings.keyGroup.getByText(m.keyStatus())).toHaveCount(0);
			return;
		}
		const text = settings.keyGroup.getByText(quoted ?? '?', { exact: true });
		await expect(text).toBeVisible();
		if (above) {
			await expect(settings.keyInput).toHaveValue('');
			const [textBox, inputBox] = [await text.boundingBox(), await settings.keyInput.boundingBox()];
			expect(textBox?.y).toBeLessThan(inputBox?.y ?? 0);
		}
	},
);

// REQ-234-5

When('I open Settings in English', async ({ page }) => {
	await new SettingsPage(page).goto();
});

// As a user gets there: Settings opens in English, and Svenska is picked in its Language
// group.
When('I open Settings in Swedish', async ({ page }) => {
	await new SettingsPage(page).goto();
	await new SettingsPage(page).choose('Language', 'Svenska');
	await new SettingsPage(page, 'sv-se').loaded();
});

Then(
	/^Settings shows its plain labels in (English|Swedish), (with|without) "([^"]*)"$/,
	async ({ page }, language: string, hint: string, noKeyHint: string) => {
		expect(noKeyHint).toBe(m.noKeyModelsHint());
		const settings = new SettingsPage(page, language === 'Swedish' ? 'sv-se' : 'en');
		const text = settings.t.bind(settings);
		await expect(
			settings.keyGroup.getByRole('heading', { name: text(m.keyCardTitle) }),
		).toBeVisible();
		await expect(settings.keyInput).toHaveAttribute('placeholder', text(m.keyPlaceholder));
		await expect(settings.keyInput).toHaveAccessibleDescription(
			text(m.keyHint, { provider: 'OpenAI', address: 'platform.openai.com/api-keys' }),
		);
		await expect(settings.saveKeyButton).toBeVisible();
		await expect(settings.modelsGroup.getByRole('heading', { name: text(m.config) })).toBeVisible();
		await expect(settings.modelsGroup.getByText(text(m.noKeyModelsHint))).toHaveCount(
			hint === 'with' ? 1 : 0,
		);
		if (hint === 'without') {
			await expect(settings.picker('text')).toHaveAccessibleDescription(text(m.textModelHelp));
			await expect(settings.picker('image')).toHaveAccessibleDescription(text(m.imageModelHelp));
			await expect(
				settings.modelsGroup.getByRole('button', { name: text(m.saveConfig), exact: true }),
			).toBeVisible();
		}
		// The instructions say where they go and how long they may be (docs/v2/ux-proposal.md).
		await expect(settings.instructionsField).toHaveAttribute(
			'placeholder',
			text(m.globalInstructionsPlaceholder),
		);
		await expect(settings.instructionsField).toHaveAccessibleDescription(
			new RegExp(`^${text(m.globalInstructionsHint).replace('.', '\\.')}`),
		);
		await expect(settings.saveInstructionsButton).toBeVisible();
	},
);

// REQ-031

Then(
	/^I can enter a key and instructions there(, and the model lists are empty)?$/,
	async ({ page }, empty: string | undefined) => {
		const settings = new SettingsPage(page);
		await expect(settings.keyInput).toBeEditable();
		await expect(settings.instructionsField).toBeEditable();
		if (empty) {
			await expect(settings.modelsGroup.getByRole('alert')).toHaveText(m.modelsUnavailable());
			for (const kind of ['text', 'image'] as const) {
				await tabTo(page, settings.picker(kind));
				await page.keyboard.press('Enter');
				await expect(page.getByRole('option')).toHaveCount(0);
				await page.keyboard.press('Escape');
			}
		}
	},
);

Then(
	/^Settings says "([^"]*)" and no longer "([^"]*)"$/,
	async ({ page }, saved: string, hint: string) => {
		await expect(page.getByRole('status').filter({ hasText: saved })).toBeVisible();
		await expect(page.getByText(hint)).toHaveCount(0);
	},
);
