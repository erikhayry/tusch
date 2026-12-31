import { m } from '#lib/paraglide/messages.js';
import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { locales } from '#lib/paraglide/runtime.js';
import { SETTINGS_COOKIE } from '#lib/server/api/settings.ts';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, chooseOption, tabTo, typeInto } from '../../keyboard';
import { VIEWS } from '../../views';

/** The model pickers, by the names the scenarios use. */
export const PICKER_NAMES = { text: m.selectTextModel(), image: m.selectImageModel() } as const;

/** The choice groups, by the English names the scenarios use. */
const CHOICE_GROUPS = {
	Language: m.languageGroup,
	Appearance: m.appearance,
	Provider: m.providerGroup,
} as const;

/** Their choices, by the names the scenarios use. */
const CHOICES: Record<string, (inputs: object, options: { locale: Locale }) => string> = {
	English: m.languageEnglish,
	Svenska: m.languageSwedish,
	System: m.themeSystem,
	Light: m.themeLight,
	Dark: m.themeDark,
	OpenAI: m.providerOpenAi,
	Google: m.providerGoogle,
};

/** Settings, found by its groups' names in the language it is shown in. */
export class SettingsPage {
	readonly keyGroup: Locator;
	readonly modelsGroup: Locator;
	readonly instructionsGroup: Locator;
	readonly keyInput: Locator;
	readonly saveKeyButton: Locator;
	readonly instructionsField: Locator;
	readonly saveInstructionsButton: Locator;
	readonly modelsDialog: Locator;
	/** The AI activity card while a key is checked, found by what it says it is doing. */
	readonly activityCard: Locator;

	constructor(
		readonly page: Page,
		readonly locale: Locale = 'en',
	) {
		const t = this.t.bind(this);
		this.keyGroup = page.getByRole('region', { name: t(m.keyCardTitle) });
		this.modelsGroup = page.getByRole('region', { name: t(m.config) });
		this.instructionsGroup = page.getByRole('region', { name: t(m.globalInstructions) });
		this.keyInput = this.keyGroup.getByLabel(t(m.byok), { exact: true });
		this.saveKeyButton = this.keyGroup.getByRole('button', { name: t(m.add), exact: true });
		this.instructionsField = this.instructionsGroup.getByLabel(t(m.globalInstructionsLabel), {
			exact: true,
		});
		this.saveInstructionsButton = this.instructionsGroup.getByRole('button', {
			name: t(m.saveGlobalInstructions),
			exact: true,
		});
		this.modelsDialog = page.getByRole('dialog', { name: t(m.modelsDialogTitle) });
		this.activityCard = page.getByRole('status').filter({ hasText: t(m.checkingKeyProgress) });
	}

	/** A message in the language Settings is shown in. */
	t<Inputs extends object>(
		message: (inputs: Inputs, options: { locale: Locale }) => string,
		...[inputs]: object extends Inputs ? [] : [Inputs]
	) {
		return message(inputs ?? ({} as Inputs), { locale: this.locale });
	}

	/** "Storage" (#1031). */
	get storageGroup() {
		return this.page.getByRole('region', { name: this.t(m.storageGroup) });
	}

	/** "Back up all comics" (#290). */
	get backUpButton() {
		return this.page.getByRole('button', { name: this.t(m.backUpLibrary), exact: true });
	}

	async goto() {
		await gotoHydrated(this.page, VIEWS.settings);
		await this.loaded();
	}

	/** The groups wait for the key status; the badge says it has come. */
	async loaded() {
		await expect(
			this.keyGroup
				.getByText(this.t(m.keyBadgeSaved))
				.or(this.keyGroup.getByText(this.t(m.keyBadgeMissing))),
		).toBeVisible();
	}

	/**
	 * A choice group ("Language", "Appearance"), as a radio group. Found by its name in either
	 * language: choosing Svenska renames the group while it is being used.
	 */
	choiceGroup(name: keyof typeof CHOICE_GROUPS) {
		const names = locales.map((locale) => CHOICE_GROUPS[name]({}, { locale }));
		return this.page.getByRole('radiogroup', { name: new RegExp(`^(${names.join('|')})$`) });
	}

	/** A choice's accessible name, from the name a scenario uses ("Dark", "Svenska"). */
	choiceName(name: string) {
		const label = CHOICES[name];
		if (!label) {
			throw new Error(`No choice "${name}"`);
		}
		return this.t(label);
	}

	/** One choice of a group, by the name a scenario uses. */
	choice(group: keyof typeof CHOICE_GROUPS, name: string) {
		return this.choiceGroup(group).getByRole('radio', { name: this.choiceName(name), exact: true });
	}

	/**
	 * Picks a choice by keyboard: Tab reaches the group's chosen radio, and the arrow keys
	 * move and pick, as in any radio group (REQ-419-8).
	 */
	async choose(group: keyof typeof CHOICE_GROUPS, name: string) {
		const target = this.choice(group, name);
		await tabTo(this.page, this.choiceGroup(group).locator('[role="radio"][aria-checked="true"]'));
		for (let step = 0; step < Object.keys(CHOICES).length; step++) {
			if ((await target.getAttribute('aria-checked')) === 'true') {
				break;
			}
			await this.page.keyboard.press('ArrowRight');
		}
		await expect(target).toHaveAttribute('aria-checked', 'true');
		await expect(target).toBeFocused();
	}

	/** Types instructions and saves them, then waits until Settings says they are saved. */
	async saveInstructions(text: string) {
		await typeInto(this.page, this.instructionsField, text);
		await activate(this.page, this.saveInstructionsButton);
		await expect(
			this.instructionsGroup
				.getByRole('status')
				.filter({ hasText: this.t(m.globalInstructionsSaved) }),
		).toBeVisible();
	}

	/** A model picker, on the page or in the models dialog. */
	picker(kind: keyof typeof PICKER_NAMES, scope: Locator = this.modelsGroup) {
		const name = kind === 'text' ? m.selectTextModel : m.selectImageModel;
		return scope.getByRole('combobox', { name: this.t(name) });
	}

	/** Types a key and saves it, then waits for the provider's answer. */
	async saveKey(key: string) {
		await typeInto(this.page, this.keyInput, key);
		await activate(this.page, this.saveKeyButton);
		await expect(this.activityCard).toHaveCount(0);
	}

	/** A picker opens only once the key's models have loaded: until then it says so (#1140). */
	async pickersReady(scope: Locator = this.modelsGroup) {
		for (const kind of ['text', 'image'] as const) {
			await expect(this.picker(kind, scope)).not.toHaveAttribute('aria-disabled', 'true');
		}
	}

	async chooseModels(textModel: string, imageModel: string, scope: Locator = this.modelsGroup) {
		await this.pickersReady(scope);
		await chooseOption(this.page, this.picker('text', scope), textModel);
		await chooseOption(this.page, this.picker('image', scope), imageModel);
		await activate(
			this.page,
			scope.getByRole('button', { name: this.t(m.saveConfig), exact: true }),
		);
	}

	async closeModelsDialog() {
		await expect(this.modelsDialog).toBeVisible();
		await activate(
			this.page,
			this.modelsDialog.getByRole('button', { name: this.t(m.later), exact: true }),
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
