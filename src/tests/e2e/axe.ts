import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Tabbing past icon buttons opens and closes their Tooltips; wait until the last one has
 * faded out, so a check sees the settled page and not a half-transparent tooltip.
 */
export async function tooltipsClosed(page: Page) {
	await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0);
}

/** axe on the settled page (REQ-035). */
export async function analyzeSettled(page: Page) {
	await tooltipsClosed(page);
	return new AxeBuilder({ page }).analyze();
}
