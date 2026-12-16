import { expect } from '@playwright/test';
import { Given, Then, When } from '../../bdd';
import { storedComics } from '../../storage';
import { LibraryPage } from '../pages/libraryPage';

Given('I have never used the app', async () => {
	// Every scenario starts from empty storage.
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
