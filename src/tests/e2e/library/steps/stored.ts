import { expect } from '@playwright/test';
import { Given, Then } from '../../bdd';
import { storedComics } from '../../storage';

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

Then('no comics are saved in this browser', async ({ page }) => {
	expect(await storedComics(page)).toEqual([]);
});

Then('a copy of the corrupt data is kept aside', async ({ page }) => {
	expect(await page.evaluate(() => localStorage.getItem('comics_db_invalid'))).toBe(CORRUPT);
});
