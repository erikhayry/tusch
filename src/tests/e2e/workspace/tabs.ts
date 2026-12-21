// The workspace's tabs: the left panel's Pages and Cast, or on a phone the bottom bar's Pages and
// Cast, each opening its list as a sheet (#810).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { tabToward } from '../keyboard';
import { pressInBar } from './toolbar';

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

/** The breakpoint, 48em: from there the left panel has the tabs (#794). */
const WIDE_FROM = 768;

/** A phone's Pages or Cast list, a sheet that the bottom bar opens (#810). */
export const listSheet = (page: Page, label: Label) =>
	page.getByRole('dialog', { name: either(label) });

/**
 * Picks a tab of the left panel (#794): Tab, or Shift+Tab, reaches the chosen tab (the tabs
 * keep one Tab stop), the arrows move to the one wanted, and Enter picks it. On a phone the
 * bottom bar opens that list as a sheet instead, unless it is open.
 */
export async function pickTab(page: Page, label: Label) {
	const list = workspaceTabs(page);
	const name = either(label);
	const tab = list.getByRole('tab', { name });
	// The bar by its name in either language, as language scenarios switch it.
	const button = page
		.getByRole('toolbar', { name: either(m.editorToolbar) })
		.getByRole('button', { name });
	// The first paint may come before the width is known, with the left panel's tabs: the
	// screen's width says which way it ends up.
	if ((page.viewportSize()?.width ?? 0) < WIDE_FROM) {
		const sheet = listSheet(page, label);
		await expect(button.or(sheet).first()).toBeVisible();
		if (!(await sheet.isVisible())) {
			await pressInBar(page, button);
		}
		await expect(sheet).toBeVisible();
		// The sheet takes focus a moment after it shows: a Tab before that walks the page behind
		// it instead (#904).
		await expect
			.poll(() => sheet.evaluate((el) => el.contains(document.activeElement)), {
				message: 'focus to move into the sheet',
			})
			.toBe(true);
		return sheet;
	}
	// Between 48em and about 70em the side panels start hidden: open them over the canvas (#811).
	const show = page
		.getByRole('toolbar', { name: either(m.editorToolbar) })
		.getByRole('button', { name: either(m.showSidePanels) });
	await expect(tab.or(show).first()).toBeVisible();
	if (!(await tab.isVisible())) {
		await pressInBar(page, show);
	}
	await expect(tab).toBeVisible();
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
	await pickTab(page, m.pagesTab);
}
