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

/** Presses `button`, one of the bar's, by keyboard. */
export async function pressInBar(page: Page, button: Locator) {
	await tabToward(page, bottomBar(page).locator('[tabindex="0"]'));
	for (let presses = 0; presses < 5 && !(await isFocused(button)); presses++) {
		await page.keyboard.press('ArrowRight');
	}
	await expect(button).toBeFocused();
	await page.keyboard.press('Enter');
}
