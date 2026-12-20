// Settings as a dialog over the screen it was opened from (#793).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { HeaderPage } from '../../app/pages/headerPage';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { VIEWS } from '../../views';
import { SettingsPage } from '../pages/settingsPage';

const settingsDialog = (page: Page) => page.getByRole('dialog', { name: m.settings() });

/** Settings opened over the library, whose side panel stays under it. */
async function expectOverLibrary(page: Page) {
	await expect(settingsDialog(page)).toBeVisible();
	await expect(page).toHaveURL((url) => url.pathname === VIEWS.settings);
	await expect(page).toHaveTitle(new RegExp(m.settings()));
	await expect(new LibraryPage(page).side).toBeAttached();
	await new SettingsPage(page).loaded();
}

/** Opens Settings from the header's link, over the screen the user is on. */
async function openFromHeader(page: Page) {
	await activate(page, new HeaderPage(page).navLink(m.settings()));
	await expect(settingsDialog(page)).toBeVisible();
}

// REQ-034, REQ-793-3

Then('a dialog titled "Settings" opens over my library', async ({ page }) => {
	await expectOverLibrary(page);
});

Then('the "Settings" dialog opens over my library', async ({ page }) => {
	await expectOverLibrary(page);
});

Given('I opened Settings from my library', async ({ page }) => {
	const library = new LibraryPage(page);
	await library.goto();
	await activate(page, library.side.getByRole('link', { name: m.settings(), exact: true }));
	await expectOverLibrary(page);
});

// REQ-793-1

When("I open Settings from the comic's header and close it", async ({ page }) => {
	await openFromHeader(page);
	await activate(page, settingsDialog(page).getByRole('button', { name: m.close(), exact: true }));
	await expect(settingsDialog(page)).toHaveCount(0);
});

// REQ-793-2

Given('I opened Settings from its comic page', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
	await openFromHeader(page);
});

When('I go back in the browser', async ({ page }) => {
	await page.goBack();
});

Then('Settings is closed and I see the comic page', async ({ page, ctx }) => {
	await expect(settingsDialog(page)).toHaveCount(0);
	await expect(page).toHaveURL(ctx.comicUrl!);
	await expect(new WorkspacePage(page).title).toBeVisible();
});
