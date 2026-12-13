import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';
import { activate } from '../keyboard';

/** The shared header (REQ-294), found by its landmarks since the layout has no other hook. */
export class HeaderPage {
	readonly page: Page;

	constructor(page: Page) {
		this.page = page;
	}

	get banner() {
		return this.page.getByRole('banner');
	}

	bannerLink(name: string) {
		return this.banner.getByRole('link', { name });
	}

	/** The wide-screen navigation, or the narrow one inside the open menu; `locale` reads its name in that language. */
	mainNav(locale?: Locale) {
		return this.page.getByRole('navigation', { name: m.mainNavigation({}, { locale }) });
	}

	/** The language menu's button; its name starts with the current language's abbreviation. */
	languageButton(locale?: Locale) {
		return this.banner.getByRole('button', { name: m.languageNavigation({}, { locale }) });
	}

	/** A language in the open language menu, by its name in the page's language ("SV Swedish"). */
	languageChoice(name: string) {
		return this.page.getByRole('menuitemradio', { name });
	}

	/** Pick a language with the keyboard: open the menu, arrow to the choice, press Enter (REQ-037). */
	async chooseLanguage(name: string, locale?: Locale) {
		await activate(this.page, this.languageButton(locale));
		await expect
			.poll(() => this.page.evaluate(() => !!document.activeElement?.closest('[role="menu"]')))
			.toBe(true);
		const choice = this.languageChoice(name);
		for (let step = 0; step < 3; step++) {
			if (await choice.evaluate((el) => el === document.activeElement)) {
				break;
			}
			await this.page.keyboard.press('ArrowDown');
		}
		await expect(choice).toBeFocused();
		await this.page.keyboard.press('Enter');
	}

	/** The narrow screens' menu button, which opens the main navigation in a sheet. */
	menuButton(locale?: Locale) {
		return this.banner.getByRole('button', { name: m.menu({}, { locale }) });
	}

	async openMenu(locale?: Locale) {
		await activate(this.page, this.menuButton(locale));
		await expect(this.mainNav(locale)).toBeVisible();
		return this.mainNav(locale);
	}
}
