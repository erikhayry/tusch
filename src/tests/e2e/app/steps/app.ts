import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';

When('I open Tusch', async ({ page }) => {
	await gotoHydrated(page, '/');
});

Then("I see the app's name as the page heading", async ({ page }) => {
	await expect(page.getByRole('heading', { level: 1, name: m.tusch() })).toBeVisible();
});
