import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { createComic } from './createdComic';
import { gotoHydrated } from './gotoHydrated';
import { tabTo } from './keyboard';
import { PATHS, test } from './views';
import { HeaderPage } from './utils/headerPage';

const NARROW = { width: 320, height: 640 };

test.describe('narrow screens: the menu', { tag: '@REQ-294-4' }, () => {
	test.use({ viewport: NARROW });

	test('shows the wordmark, the language menu, the menu button and the Theme button', async ({
		page,
	}) => {
		const header = new HeaderPage(page);
		await gotoHydrated(page, `/comic/${await createComic(page)}`);

		await expect(header.bannerLink(m.tusch())).toBeVisible();
		await expect(header.mainNav()).toBeHidden();
		await expect(header.languageButton()).toBeVisible();
		await expect(header.menuButton()).toBeVisible();
		await expect(header.banner.getByRole('button', { name: m.theme() })).toBeVisible();
	});

	for (const [name, target] of [
		[m.comics(), PATHS.landing],
		[m.createNewComic(), PATHS.create],
		[m.settings(), PATHS.settings],
	] as const) {
		test(`${name} is in the menu and leads to its page`, async ({ page }) => {
			const header = new HeaderPage(page);
			await gotoHydrated(page, `/comic/${await createComic(page)}`);
			const nav = await header.openMenu();
			const link = nav.getByRole('link', { name, exact: true });

			await tabTo(page, link, 5);
			await page.keyboard.press('Enter');

			await expect(page).toHaveURL((u) => u.pathname === target);
		});
	}
});
