import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { COMIC_STYLES } from '../../../../../tests/e2e/comicStyles';
import { CreatePage } from './utils/createPage';

const cardOf = (page: Page, name: string): Locator =>
	page.getByRole('group', { name: m.comicStyles() }).locator('label', {
		has: page.getByText(name, { exact: true }),
	});

const topOf = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().top);

test.describe('the swatch fills the card above its name', { tag: '@REQ-040' }, () => {
	for (const [width, height] of [
		[1280, 800],
		[320, 640],
	]) {
		test(`each swatch is card-wide, 4:3 and above the name at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await new CreatePage(page).goto();

			for (const { name } of COMIC_STYLES()) {
				const card = cardOf(page, name);
				const image = card.locator('img');
				await expect(image).toHaveCount(1);
				const cardBox = await card.evaluate((el) => {
					const { x, width } = el.getBoundingClientRect();
					const style = getComputedStyle(el);
					return { x, width, border: parseFloat(style.borderLeftWidth) };
				});
				const imageBox = await image.evaluate((el) => {
					const { x, width, height } = el.getBoundingClientRect();
					return { x, width, height, fit: getComputedStyle(el).objectFit };
				});
				// Edge to edge: as wide as the card inside its border.
				expect(Math.abs(imageBox.width - (cardBox.width - 2 * cardBox.border))).toBeLessThan(1.5);
				expect(Math.abs(imageBox.height - (imageBox.width * 3) / 4)).toBeLessThanOrEqual(1);
				expect(imageBox.fit).toBe('cover');
				expect(await topOf(image)).toBeLessThan(await topOf(card.getByText(name, { exact: true })));
			}
		});
	}
});
