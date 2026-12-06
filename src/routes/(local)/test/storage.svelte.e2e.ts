import { expect, test } from '@playwright/test';
import { EXAMPLE_KEPT as EXAMPLE, seedComics } from '../../../tests/e2e/examples';
import { gotoHydrated } from '../../../tests/e2e/gotoHydrated';

// REQ-036's bundled images need a stored example, which only a returning visitor has (#326).
// The other storage tests are in imageFiles.svelte.e2e.ts; REQ-026 is in library.feature.

const PANEL = EXAMPLE.panels[0];
const PANEL_URL = `/comic/${EXAMPLE.id}/${PANEL.id}`;

test.describe('missing images', { tag: '@REQ-036' }, () => {
	test('example comics show their bundled images', async ({ page }) => {
		await seedComics(page, [EXAMPLE]);
		await gotoHydrated(page, PANEL_URL);
		await expect(page.locator(`img[src="${PANEL.image!.portrait!.src}"]`).first()).toBeVisible();
	});
});
