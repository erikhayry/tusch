import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { Then, When } from '../../../../tests/e2e/bdd';

const saveButton = (page: Page) =>
	page.getByRole('button', { name: m.saveGlobalInstructions(), exact: true });

// Settings is server-rendered, so its HTML (and the form) shows before the app's scripts
// run. Holding them back is how a slow connection looks: the page is there, not yet live.
// The held requests stay pending until `unroute` lets them through.

When("I open Settings and its scripts haven't loaded yet", async ({ page }) => {
	await page.route('**/_app/immutable/**/*.js', () => undefined);
	await page.goto('/settings');
	await expect(saveButton(page)).toBeVisible();
});

Then('"Save instructions" can\'t be pressed yet', async ({ page }) => {
	await expect(saveButton(page)).toBeDisabled();
});

When('the scripts load', async ({ page }) => {
	await page.unroute('**/_app/immutable/**/*.js');
	await expect(page.locator('html[data-hydrated]')).toHaveCount(1);
});

Then('"Save instructions" can be pressed', async ({ page }) => {
	await expect(saveButton(page)).toBeEnabled();
});
