import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

/** Enough for the busiest view; a bound turns an unreachable control into a clear failure. */
const MAX_TABS = 80;

/** The focused element, for failure messages. */
function describeFocused(page: Page): Promise<string> {
	return page.evaluate(() => {
		const el = document.activeElement;
		if (!el || el === document.body) {
			return 'nothing (document body)';
		}
		const label = el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? '';
		return `<${el.tagName.toLowerCase()}> "${label}"`;
	});
}

/**
 * Moves focus to `target` the way a keyboard user does: Tab from wherever focus is until
 * the target has it (REQ-037). Fails, naming the focused element, if it never does.
 */
async function tabTo(page: Page, target: Locator): Promise<void> {
	for (let presses = 0; presses <= MAX_TABS; presses++) {
		if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
			await expect(target).toBeFocused();
			return;
		}
		if (presses < MAX_TABS) {
			await page.keyboard.press('Tab');
		}
	}
	throw new Error(
		`Could not reach ${target} with Tab in ${MAX_TABS} presses; focus ended on ${await describeFocused(page)}`,
	);
}

/** Tabs to a control and presses Enter (links, buttons) or Space. */
export async function activate(page: Page, target: Locator, key: 'Enter' | 'Space' = 'Enter') {
	await tabTo(page, target);
	await page.keyboard.press(key);
}
