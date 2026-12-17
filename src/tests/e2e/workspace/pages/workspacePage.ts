import type { Locator, Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { m } from '#lib/paraglide/messages.js';

/** A comic's workspace, found by its sections' names in the language it is shown in. */
export class WorkspacePage {
	readonly title: Locator;
	readonly panels: Locator;
	readonly characters: Locator;

	constructor(
		readonly page: Page,
		readonly locale: Locale = 'en',
	) {
		const t = (message: (inputs: object, options: { locale: Locale }) => string) =>
			message({}, { locale });
		this.title = page.getByRole('heading', { level: 1 });
		this.panels = page.getByRole('region', { name: t(m.workspacePanels) }).getByRole('listitem');
		this.characters = page
			.getByRole('region', { name: t(m.workspaceCharacters) })
			.getByRole('listitem');
	}
}
