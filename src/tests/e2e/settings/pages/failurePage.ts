// An AI action's failure, with the field for a new key (#1056).
import type { Locator, Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import type { Ctx } from '../../bdd';

/** The activity card of `ctx.card`, or the place `ctx.failure` names when it is shown elsewhere. */
export class FailurePage {
	readonly failure: Locator;
	readonly settingsLink: Locator;
	readonly anyKeyField: Locator;
	readonly inputs: Locator;
	readonly saveKeyButton: Locator;

	constructor(
		readonly page: Page,
		ctx: Ctx,
	) {
		this.failure = ctx.failure ?? activityCard(page, ctx.card ?? 'panel', 'failed');
		this.settingsLink = this.failure.getByRole('link', { name: m.settings(), exact: true });
		this.anyKeyField = this.failure.getByLabel(/^New .* key$/);
		this.inputs = this.failure.locator('input');
		this.saveKeyButton = this.failure.getByRole('button', { name: m.saveKeyAndRetry() });
	}

	field(label: string) {
		return this.failure.getByLabel(label, { exact: true });
	}

	keyField(provider = 'OpenAI') {
		return this.field(m.newKeyLabel({ provider }));
	}

	button(name: string) {
		return this.failure.getByRole('button', { name, exact: true });
	}

	text(words: string) {
		return this.failure.getByText(words, { exact: true });
	}

	/** "Other ways to say it", where a failed suggestion shows. */
	static otherWays(inspector: Locator) {
		return inspector.getByRole('group', { name: m.otherWays(), exact: true });
	}

	/** A custom style's failure, on its card in New comic. */
	static styleFailure(page: Page) {
		return page.getByRole('region', { name: m.generationFailedStyleTitle(), exact: true });
	}
}
