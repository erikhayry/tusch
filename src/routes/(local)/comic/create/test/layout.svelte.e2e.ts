import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';
import { tabTo } from '../../../../../tests/e2e/keyboard';
import { imageFormatSelect } from '../../../../../tests/e2e/imageFormat';
import { CreatePage } from './utils/createPage';

test.describe('form footer', () => {
	test(
		'Tab order is URL, story, instructions, panels, image format, style, then the footer',
		{ tag: '@REQ-306-1' },
		async ({ page }) => {
			const createPage = await new CreatePage(page).goto();
			const form = page.locator('form');
			const order = [
				createPage.urlInput,
				createPage.storyInput,
				createPage.instructionsInput,
				createPage.panelCountInput,
				imageFormatSelect(page),
				createPage.styleRadio(m.styleAnime()),
				form.getByRole('link', { name: m.settings() }),
				form.getByRole('link', { name: m.cancel() }),
				createPage.submitButton,
			];

			await tabTo(page, order[0]);
			for (const control of order.slice(1)) {
				await page.keyboard.press('Tab');
				await expect(control).toBeFocused();
			}
		},
	);
});

test('a created comic still opens from the new button', { tag: '@REQ-005' }, async ({ page }) => {
	await gotoHydrated(page, '/comic/create');
	const createPage = new CreatePage(page);

	await createPage.fillUrl('https://example.com/article');
	await createPage.submit();

	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
});
