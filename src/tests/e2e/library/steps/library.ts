import { expect } from '@playwright/test';
import { Given, Then, When } from '../../bdd';
import { storedComics } from '../../storage';
import { LibraryPage } from '../pages/libraryPage';

const CORRUPT = '{not json';

Given('I have never used the app', async () => {
	// Every scenario starts from empty storage.
});

Given('my browser holds corrupt comic data', async ({ page }) => {
	await page.addInitScript((raw) => {
		// Once per tab: the app's own copy of the corrupt data must survive a reload.
		if (sessionStorage.getItem('seeded-corrupt')) {
			return;
		}
		sessionStorage.setItem('seeded-corrupt', '1');
		localStorage.setItem('comics_db', raw);
	}, CORRUPT);
});

When('I open my library', async ({ page }) => {
	await new LibraryPage(page).goto();
});

Then('my library is empty', async ({ page }) => {
	const library = new LibraryPage(page);
	await expect(library.heading).toBeVisible();
	await expect(library.emptyMessage).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
});

Then('no comics are saved in this browser', async ({ page }) => {
	expect(await storedComics(page)).toEqual([]);
});

Then('a copy of the corrupt data is kept aside', async ({ page }) => {
	expect(await page.evaluate(() => localStorage.getItem('comics_db_invalid'))).toBe(CORRUPT);
});
