import { expect } from '@playwright/test';
import { test, VIEW_ACTIONS, VIEW_NAMES } from './views';

/**
 * No view scrolls horizontally at 320 CSS px (WCAG 1.4.10). The raw view is
 * covered by the loop: its JSON must wrap or scroll inside its own box.
 */
test.describe('reflow at 320 px', { tag: '@REQ-040' }, () => {
	test.use({ viewport: { width: 320, height: 640 } });

	for (const name of VIEW_NAMES) {
		test(name, async ({ openView }) => {
			const page = await openView(name);
			await page.waitForLoadState('networkidle');
			// After settling: the generating dialog holds its request open.
			await VIEW_ACTIONS[name]?.(page);
			const { scrollWidth, clientWidth } = await page.evaluate(() => ({
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			}));
			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		});
	}
});
