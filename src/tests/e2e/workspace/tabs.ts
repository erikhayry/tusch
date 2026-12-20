// The workspace's tabs: the left panel's Pages and Cast, or a phone's Pages, Panel and Cast.
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { tabToward } from '../keyboard';

type Label = (inputs?: Record<string, never>, options?: { locale?: 'en' | 'sv-se' }) => string;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A tab's name in either language, since a scenario may have switched to Swedish. */
const either = (label: Label) =>
	new RegExp(
		`^(${escape(label({}, { locale: 'en' }))}|${escape(label({}, { locale: 'sv-se' }))})$`,
	);

/** The workspace's own tabs: a panel image has tabs of its own for its variants. */
const workspaceTabs = (page: Page) => page.getByRole('tablist', { name: either(m.workspaceTabs) });

const isFocused = (locator: Locator) =>
	locator.evaluate((el) => el === document.activeElement).catch(() => false);

/**
 * Picks a tab of the left panel (#794), or a phone's: Tab, or Shift+Tab, reaches the chosen
 * tab (the tabs keep one Tab stop), the arrows move to the one wanted, and Enter picks it.
 * Only the tabs on screen have the role, so this finds the ones shown.
 */
export async function pickTab(page: Page, label: Label) {
	const list = workspaceTabs(page);
	const name = either(label);
	const tab = list.getByRole('tab', { name });
	if ((await tab.getAttribute('aria-selected')) !== 'true') {
		await tabToward(page, list.getByRole('tab', { selected: true }));
		for (let presses = 0; presses < 3 && !(await isFocused(tab)); presses++) {
			await page.keyboard.press('ArrowRight');
		}
		await expect(tab).toBeFocused();
		await page.keyboard.press('Enter');
	}
	await expect(tab).toHaveAttribute('aria-selected', 'true');
	return page.getByRole('tabpanel', { name });
}

/** Opens the Pages tab, unless it shows already: the cover, the panels and Comic details. */
export async function showPages(page: Page) {
	const tab = workspaceTabs(page).getByRole('tab', { name: either(m.pagesTab) });
	if ((await tab.getAttribute('aria-selected')) !== 'true') {
		await pickTab(page, m.pagesTab);
	}
}
