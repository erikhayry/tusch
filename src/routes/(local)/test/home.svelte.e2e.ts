import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { createComic, storedComic } from '../../../tests/e2e/createdComic';
import { activate } from '../../../tests/e2e/keyboard';
import { CreatePage } from '../comic/create/test/utils/createPage';
import { LandingPage } from './utils/landingPage';
import { confirmDeletion } from '../../../tests/e2e/confirm';

test(
	'shows the name of a new style on the card of a comic made with it',
	{ tag: '@REQ-306-2' },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		await createPage.fillUrl('https://example.com/article');
		await createPage.chooseStyle(m.styleUkiyoE());
		await createPage.submit();
		await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
		const created = await storedComic(page, page.url().split('/').at(-1) ?? '');
		const landingPage = await new LandingPage(page).goto();

		expect(created.style).toBe('ukiyo-e');
		await expect(
			landingPage
				.card(created.title)
				.getByText(`${m.styleUkiyoE()} · ${m.panelCount({ count: created.panels.length })}`, {
					exact: true,
				}),
		).toBeVisible();
	},
);

test.describe('home view heading', () => {
	test(
		'reads "Your comics" with the number of comics, which drops on delete',
		{ tag: '@REQ-002' },
		async ({ page }) => {
			const created = await storedComic(page, await createComic(page));
			const landingPage = await new LandingPage(page).goto();
			const count = (n: number) =>
				landingPage.comicsHeading.locator('xpath=..').getByText(String(n), { exact: true });

			await expect(landingPage.comicsHeading).toBeVisible();
			await expect(count(1)).toBeVisible();

			await activate(page, landingPage.deleteComicButton(created.title));
			await confirmDeletion(page);

			await expect(count(0)).toBeVisible();
			await expect(count(1)).toBeHidden();
		},
	);
});
