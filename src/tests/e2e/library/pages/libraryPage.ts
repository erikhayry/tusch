import { m } from '#lib/paraglide/messages.js';
import type { Locator, Page } from '@playwright/test';
import { gotoHydrated } from '../../gotoHydrated';

export class LibraryPage {
	readonly heading: Locator;
	readonly emptyMessage: Locator;

	constructor(readonly page: Page) {
		this.heading = page.getByRole('heading', { level: 1, name: m.yourComics() });
		this.emptyMessage = page.getByRole('main').getByText(m.emptyLibrary(), { exact: true });
	}

	async goto() {
		await gotoHydrated(this.page, '/');
	}
}
