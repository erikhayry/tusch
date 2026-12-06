import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { pageColours } from '../../routes/(local)/comic/[id]/view/test/utils/pageColours';
import { luminance } from './contrast';
import { activate, tabTo } from './keyboard';

export type Theme = 'system' | 'light' | 'dark';

const LABELS: Record<Theme, () => string> = {
	system: () => m.themeSystem(),
	light: () => m.themeLight(),
	dark: () => m.themeDark(),
};

/** The header's "Theme" button (the app header or the reader's own). */
export function themeButton(page: Page): Locator {
	return page.getByRole('banner').getByRole('button', { name: m.theme(), exact: true });
}

export function themeChoice(page: Page, theme: Theme): Locator {
	return page.getByRole('radio', { name: LABELS[theme](), exact: true });
}

/** Open the menu with the keyboard (REQ-037). */
export async function openThemeMenu(page: Page): Promise<void> {
	// Fails fast and clearly when there is no button, instead of tabbing through the page.
	await expect(themeButton(page)).toBeVisible();
	await activate(page, themeButton(page));
	await expect(page.getByRole('radio')).toHaveCount(3);
}

/** The menu's order; the radios wrap, so the shorter way round is one arrow press. */
const ORDER: readonly Theme[] = ['system', 'light', 'dark'];

/**
 * Open the menu and pick a choice with the keyboard. Moving the radio selection picks it and
 * closes the menu, so the helper presses one arrow, in the direction that reaches the target
 * (a wrap counts), and never polls after the menu has closed. Picking the current choice
 * closes the menu with Escape instead.
 */
export async function chooseTheme(page: Page, theme: Theme): Promise<void> {
	await openThemeMenu(page);
	const checked = page.getByRole('radio', { checked: true });
	await tabTo(page, checked);
	const current = (await checked.inputValue()) as Theme;
	if (current === theme) {
		await page.keyboard.press('Escape');
		return;
	}
	const steps = (ORDER.indexOf(theme) - ORDER.indexOf(current) + ORDER.length) % ORDER.length;
	await page.keyboard.press(steps === 1 ? 'ArrowDown' : 'ArrowUp');
}

export async function expectThemeMenuClosed(page: Page): Promise<void> {
	await expect(page.getByRole('radio')).toHaveCount(0);
	await expect(themeButton(page)).toBeFocused();
}

/** Dark when the text is lighter than its background. */
export function isDarkColours(background: string, text: string): boolean {
	return luminance(background) < luminance(text);
}

export async function isDark(page: Page): Promise<boolean> {
	const { background, text } = await pageColours(page);
	return isDarkColours(background, text);
}

export async function expectDark(page: Page, dark: boolean): Promise<void> {
	await expect.poll(() => isDark(page)).toBe(dark);
}
