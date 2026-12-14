import { expect, test } from '@playwright/test';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

test.describe('viewer edge cases', () => {
	test('a missing comic shows not found', { tag: '@REQ-024' }, async ({ page }) => {
		await gotoHydrated(page, `/comic/${MISSING_ID}/view`);

		await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
		await expect(page.getByText('Comic not found')).toBeVisible();
	});
});
