import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { activate, typeInto } from '../../keyboard';

/** The first run on the empty Library: its two ways to start and the key step. */
export class FirstRunPage {
	readonly section: Locator;
	readonly makeWithAi: Locator;
	readonly writeYourself: Locator;
	readonly keyInput: Locator;
	readonly saveKeyButton: Locator;
	readonly modelsDialog: Locator;

	constructor(readonly page: Page) {
		this.section = page.getByRole('region', { name: m.welcomeHeading() });
		this.makeWithAi = this.section.getByRole('button', { name: m.makeWithAi(), exact: true });
		this.writeYourself = this.section.getByRole('link', { name: m.writeYourself(), exact: true });
		this.keyInput = this.section.getByLabel(m.byok(), { exact: true });
		this.saveKeyButton = this.section.getByRole('button', { name: m.add(), exact: true });
		this.modelsDialog = page.getByRole('dialog', { name: m.modelsDialogTitle() });
	}

	/** "Make a comic with AI", then the key, saved once OpenAI has answered. */
	async saveKey(key: string) {
		await activate(this.page, this.makeWithAi);
		await expect(this.keyInput).toBeFocused();
		await this.enterKey(key);
	}

	async enterKey(key: string) {
		await typeInto(this.page, this.keyInput, key);
		await activate(this.page, this.saveKeyButton);
		await expect(
			this.section.getByRole('status').filter({ hasText: m.checkingKeyProgress() }),
		).toHaveCount(0);
	}
}
