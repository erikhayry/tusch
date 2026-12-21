// The editor's bottom bar (#795), a toolbar with one Tab stop: Tab reaches the button that holds
// it, the arrow keys move along, and Enter presses.
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { tabToward } from '../keyboard';

export const bottomBar = (page: Page) => page.getByRole('toolbar', { name: m.editorToolbar() });

/** A button of the bottom bar, by its name. */
export const inBar = (page: Page, name: string) =>
	bottomBar(page).getByRole('button', { name, exact: true });

const isFocused = (locator: Locator) =>
	locator.evaluate((el) => el === document.activeElement).catch(() => false);

/** The focused element's name, to tell one item of the bar from the next. */
const focusedItem = (page: Page) =>
	page.evaluate(() => {
		const el = document.activeElement;
		return el?.getAttribute('aria-label') ?? el?.textContent ?? '';
	});

/** Presses `button`, one of the bar's, by keyboard. */
export async function pressInBar(page: Page, button: Locator) {
	await focusInBar(page, button);
	await page.keyboard.press('Enter');
}

/** Moves focus to `button`, one of the bar's: Tab to the bar, then the arrow keys along it. */
export async function focusInBar(page: Page, button: Locator) {
	await tabToward(page, bottomBar(page).locator('[tabindex="0"]'));
	for (let presses = 0; presses < 10 && !(await isFocused(button)); presses++) {
		const from = await focusedItem(page);
		await page.keyboard.press('ArrowRight');
		// The toolbar moves focus with a Command: wait for it to land, as a person does before
		// the next key, so a late move can't pull focus back.
		await expect.poll(() => focusedItem(page)).not.toBe(from);
	}
	await expect(button).toBeFocused();
}
