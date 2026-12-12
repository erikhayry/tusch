import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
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
