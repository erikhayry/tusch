import type { Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';

/** The header's links, by the English label a scenario names. */
const LABELS: Record<string, () => string> = { Library: m.library, Settings: m.settings };

/** The shared header (REQ-294), found by its landmarks. */
export class HeaderPage {
	constructor(readonly page: Page) {}

	get banner() {
		return this.page.getByRole('banner');
	}

	/** The bar inside the header, whose edges match the main content (REQ-330-1). */
	get bar() {
		return this.banner.locator(':scope > div');
	}

	bannerLink(name: string) {
		return this.banner.getByRole('link', { name, exact: true });
	}

	/** A link in the main navigation, by its English label. */
	navLink(label: string) {
		const name = LABELS[label];
		if (!name) {
			throw new Error(`No header link "${label}"`);
		}
		return this.page
			.getByRole('navigation', { name: m.mainNavigation() })
			.getByRole('link', { name: name(), exact: true });
	}
}
