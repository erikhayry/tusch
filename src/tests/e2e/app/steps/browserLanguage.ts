// The language of a first visit follows the browser's (REQ-1076-1), and a choice wins (REQ-1076-2).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then } from '../../bdd';
import { SettingsPage } from '../../settings/pages/settingsPage';

const ENGLISH = 'en';
const SWEDISH = 'sv-se';

// Both a scenario's languages and Playwright's `locale` stop at one tag, so the list the
// browser reports is set before any script of the page runs.
Given(
	/^my browser asks for ((?:"[^"]*"(?:, then )?)+?)(?:, and I have never chosen a language)?$/,
	async ({ page }, asked: string) => {
		const languages = [...asked.matchAll(/"([^"]*)"/g)].map((match) => match[1]);
		await page.addInitScript((list) => {
			Object.defineProperty(navigator, 'languages', { get: () => list });
			Object.defineProperty(navigator, 'language', { get: () => list[0] });
		}, languages);
	},
);

Given('I chose English in Settings', async ({ page }) => {
	// The browser asks for Swedish, so Settings opens in Swedish.
	const settings = new SettingsPage(page, SWEDISH);
	await settings.goto();
	await settings.choose('Language', 'English');
});

Then(
	/^the app is in (Swedish|English)(, and the page says it is)?$/,
	async ({ page }, language: string, pageSays: string | undefined) => {
		const locale = language === 'Swedish' ? SWEDISH : ENGLISH;
		const heading = m.yourComics({}, { locale });
		await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
		if (pageSays) {
			await expect(page.locator('html')).toHaveAttribute('lang', locale);
		}
	},
);
