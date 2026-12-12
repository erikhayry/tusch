import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { STYLE_CARDS } from '../../../../../../tests/e2e/comicStyles';
import { activate, tabTo, typeInto } from '../../../../../../tests/e2e/keyboard';

export class CreatePage {
	readonly page: Page;
	readonly heading: Locator;
	readonly urlInput: Locator;
	readonly storyInput: Locator;
	readonly storyCount: Locator;
	readonly instructionsInput: Locator;
	readonly instructionsCount: Locator;
	readonly customStyleInput: Locator;
	readonly customStyleCount: Locator;
	readonly panelCountInput: Locator;
	readonly submitButton: Locator;
	readonly error: Locator;

	constructor(page: Page, locale: Locale = 'en') {
		this.page = page;
		this.heading = page.getByRole('heading', { name: m.createNewComic(), level: 1 });
		this.urlInput = page.getByRole('textbox', { name: m.urlToSource() });
		this.storyInput = page.getByRole('textbox', { name: m.yourStory({}, { locale }) });
		this.storyCount = page.getByText(/^[\d,]+ of 10,000$/);
		this.instructionsInput = page.getByRole('textbox', {
			name: m.createComicInstructionsLabel({}, { locale }),
			exact: true,
		});
		// Both counters read "<n> of 500", so each is found by its own id.
		this.instructionsCount = page.locator('#create-comic-instructions-count');
		this.customStyleInput = page.getByRole('textbox', { name: m.customStyleLabel({}, { locale }) });
		this.customStyleCount = page.locator('#create-comic-custom-style-count');
		this.panelCountInput = page.getByRole('spinbutton', {
			name: `${m.createComicPanelCount({}, { locale })} ${m.optional({}, { locale })}`,
			exact: true,
		});
		this.submitButton = page.getByRole('button', { name: m.createComicSubmit({}, { locale }) });
		this.error = page.getByTestId('error-test-id');
	}

	/** The style card's radio, found by its name. */
	styleRadio(name: string) {
		return this.page.getByRole('radio', { name });
	}

	/** Arrow from the chosen style card (the first, unless the form started with another) to the named one. */
	async chooseStyle(name: string) {
		const names = STYLE_CARDS().map((style) => style.name);
		const cards = this.page.getByRole('group', { name: m.comicStyles() });
		await tabTo(this.page, cards.getByRole('radio', { checked: true }));
		const checks = await Promise.all(
			names.map((candidate) => this.styleRadio(candidate).isChecked()),
		);
		const from = checks.indexOf(true);
		const steps = names.findIndex((candidate) => candidate === name) - from;
		for (let step = 0; step < Math.abs(steps); step++) {
			await this.page.keyboard.press(steps > 0 ? 'ArrowRight' : 'ArrowLeft');
		}
		await expect(this.styleRadio(name)).toBeChecked();

		return this;
	}

	async fillUrl(url: string) {
		await typeInto(this.page, this.urlInput, url);

		return this;
	}

	/** Keyboard-driven paste: typing 10,000 characters key by key is too slow. */
	async pasteStory(story: string) {
		await expect(this.storyInput).toBeVisible();
		await tabTo(this.page, this.storyInput);
		await this.page.keyboard.press('ControlOrMeta+A');
		await this.page.keyboard.insertText(story);

		return this;
	}

	/** Keyboard-driven insert, as for the story. */
	async typeInstructions(text: string) {
		await tabTo(this.page, this.instructionsInput);
		await this.page.keyboard.press('ControlOrMeta+A');
		await this.page.keyboard.insertText(text);

		return this;
	}

	async setPanelCount(count: string) {
		await typeInto(this.page, this.panelCountInput, count);

		return this;
	}

	/** Skip the browser's own validation so the server's check is what answers. */
	async submitToServer() {
		await this.page.locator('form[action$="create-comic"]').evaluate((form) => {
			form.setAttribute('novalidate', '');
		});

		return this.submit();
	}

	async submit() {
		await activate(this.page, this.submitButton);

		return this;
	}

	async goto() {
		await gotoHydrated(this.page, `/comic/create`);

		return this;
	}
}
