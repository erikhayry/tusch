import { m } from '#lib/paraglide/messages.js';
import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { SETTINGS_COOKIE } from '#lib/server/api/settings.ts';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, chooseOption, typeInto } from '../../keyboard';
import { VIEWS } from '../../views';

/** The model pickers, by the names the scenarios use. */
export const PICKER_NAMES = { text: m.selectTextModel(), image: m.selectImageModel() } as const;

/** Settings, found by its groups' names. */
export class SettingsPage {
	readonly keyGroup: Locator;
	readonly modelsGroup: Locator;
	readonly keyInput: Locator;
	readonly saveKeyButton: Locator;
	readonly modelsDialog: Locator;
	/** The checking state, until #634's AI activity card replaces it. */
	readonly activityCard: Locator;

	constructor(readonly page: Page) {
		this.keyGroup = page.getByRole('region', { name: m.keyCardTitle() });
		this.modelsGroup = page.getByRole('region', { name: m.config() });
		this.keyInput = this.keyGroup.getByLabel(m.byok(), { exact: true });
		this.saveKeyButton = this.keyGroup.getByRole('button', { name: m.add(), exact: true });
		this.modelsDialog = page.getByRole('dialog', { name: m.modelsDialogTitle() });
		this.activityCard = page.getByRole('status').filter({ hasText: m.checkingKeyProgress() });
	}

	async goto() {
		await gotoHydrated(this.page, VIEWS.settings);
		// The groups wait for the key status; the badge says it has come.
		await expect(
			this.keyGroup.getByText(m.keyBadgeSaved()).or(this.keyGroup.getByText(m.keyBadgeMissing())),
		).toBeVisible();
	}

	/** A model picker, on the page or in the models dialog. */
	picker(kind: keyof typeof PICKER_NAMES, scope: Locator = this.modelsGroup) {
		return scope.getByRole('combobox', { name: PICKER_NAMES[kind] });
	}

	/** Types a key and saves it, then waits for OpenAI's answer. */
	async saveKey(key: string) {
		await typeInto(this.page, this.keyInput, key);
		await activate(this.page, this.saveKeyButton);
		await expect(this.activityCard).toHaveCount(0);
	}

	async chooseModels(textModel: string, imageModel: string, scope: Locator = this.modelsGroup) {
		await chooseOption(this.page, this.picker('text', scope), textModel);
		await chooseOption(this.page, this.picker('image', scope), imageModel);
		await activate(this.page, scope.getByRole('button', { name: m.saveConfig(), exact: true }));
	}

	async closeModelsDialog() {
		await expect(this.modelsDialog).toBeVisible();
		await activate(
			this.page,
			this.modelsDialog.getByRole('button', { name: m.later(), exact: true }),
		);
		await expect(this.modelsDialog).toHaveCount(0);
	}
}

/** The key cookie the server set, if any. */
export async function keyCookie(context: BrowserContext) {
	return (await context.cookies()).find(({ name }) => name === SETTINGS_COOKIE.key);
}

/** A key kept from an earlier visit, as the server would have set it. */
export function keepKey(context: BrowserContext, value: string) {
	return context.addCookies([
		{
			name: SETTINGS_COOKIE.key,
			value,
			domain: 'localhost',
			path: '/api',
			httpOnly: true,
			secure: true,
			sameSite: 'Strict',
		},
	]);
}
