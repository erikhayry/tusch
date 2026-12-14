import { analyzeSettled } from '../../../../../../tests/e2e/axe';
import { expect, test } from '@playwright/test';
import {
	createComicWithImageOnFirstPanel,
	gotoPanel,
	referenceOption,
} from './utils/characterReferences';

test.describe('character references on the panel image form', () => {
	for (const colorScheme of ['light', 'dark'] as const) {
		test(
			`the picker has no axe violations in the ${colorScheme} colour scheme`,
			{ tag: ['@REQ-035'] },
			async ({ page }) => {
				await page.emulateMedia({ colorScheme });
				const { comicId, b, shared } = await createComicWithImageOnFirstPanel(page);
				await gotoPanel(page, comicId, b.id);
				await expect(referenceOption(page, shared.name, 1)).toBeVisible();

				const { violations } = await analyzeSettled(page);

				expect(
					violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((n) => n.target) })),
				).toEqual([]);
			},
		);
	}

	test.describe('at 320 px', { tag: ['@REQ-040'] }, () => {
		test.use({ viewport: { width: 320, height: 640 } });

		test('the picker does not scroll horizontally', async ({ page }) => {
			const { comicId, b, shared } = await createComicWithImageOnFirstPanel(page);
			await gotoPanel(page, comicId, b.id);
			await expect(referenceOption(page, shared.name, 1)).toBeVisible();

			const { scrollWidth, clientWidth } = await page.evaluate(() => ({
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			}));

			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		});
	});
});
