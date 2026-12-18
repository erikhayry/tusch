// Every page follows the colour scheme the user chose, or the system's (REQ-044, REQ-419-5).
import { expect } from '@playwright/test';
import { Then, When } from '../../bdd';
import { expectScheme } from '../../colourScheme';
import { gotoHydrated } from '../../gotoHydrated';
import { comicOf } from '../../panelImages';
import { ReaderPage } from '../../reader/pages/readerPage';

When(
	"I open my library, the comic's workspace and the Reader with a light and then a dark colour scheme on my system",
	async ({ page, ctx }) => {
		ctx.views = ['/', comicOf(ctx), new ReaderPage(page, comicOf(ctx)).address];
	},
);

Then('each page is light, then dark, without a reload', async ({ page, ctx }) => {
	expect(ctx.views?.length).toBe(3);
	for (const address of ctx.views ?? []) {
		await page.emulateMedia({ colorScheme: 'light' });
		await gotoHydrated(page, address);
		await expectScheme(page, 'light');
		// Marked, so the dark check knows the page did not load again.
		await page.evaluate(() => {
			(window as { tuschSameWindow?: boolean }).tuschSameWindow = true;
		});
		await page.emulateMedia({ colorScheme: 'dark' });
		await expectScheme(page, 'dark');
		expect(
			await page.evaluate(() => (window as { tuschSameWindow?: boolean }).tuschSameWindow),
			`${address} turned dark without a reload`,
		).toBe(true);
	}
});

Then('the reader is light', async ({ page, ctx }) => {
	await expect(page).toHaveURL(new RegExp(`${new ReaderPage(page, comicOf(ctx)).address}$`));
	await expectScheme(page, 'light');
});
