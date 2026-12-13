import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { pageColours } from '../../routes/(local)/comic/[id]/view/test/utils/pageColours';
import { luminance } from './contrast';
import { activate } from './keyboard';

export type Theme = 'system' | 'light' | 'dark';

const LABELS: Record<Theme, () => string> = {
	system: () => m.themeSystem(),
	light: () => m.themeLight(),
	dark: () => m.themeDark(),
};
const LABELS_COUNT = Object.keys(LABELS).length;

/** The header's "Theme" button (the app header or the reader's own). */
export function themeButton(page: Page): Locator {
	return page.getByRole('banner').getByRole('button', { name: m.theme(), exact: true });
}

/** The menu's choices: shadcn-svelte's Dropdown Menu radio items (#451). */
function themeChoices(page: Page): Locator {
	return page.getByRole('menuitemradio');
}

export function themeChoice(page: Page, theme: Theme): Locator {
	return page.getByRole('menuitemradio', { name: LABELS[theme](), exact: true });
}

/** Open the menu with the keyboard (REQ-037). */
export async function openThemeMenu(page: Page): Promise<void> {
	// Fails fast and clearly when there is no button, instead of tabbing through the page.
	await expect(themeButton(page)).toBeVisible();
	await activate(page, themeButton(page));
	await expect(themeChoices(page)).toHaveCount(3);
}

/**
 * Open the menu and pick a choice with the keyboard: the arrow keys move through the menu
 * (it opens with focus on its first item) and Enter picks the focused choice, which closes it.
 */
export async function chooseTheme(page: Page, theme: Theme): Promise<void> {
	await openThemeMenu(page);
	// The menu moves focus into itself just after it opens; an arrow key before that is lost.
	await expect
		.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="menu"]')))
		.toBe(true);
	const target = themeChoice(page, theme);
	for (let step = 0; step < LABELS_COUNT; step++) {
		if (await target.evaluate((el) => el === document.activeElement)) {
			break;
		}
		await page.keyboard.press('ArrowDown');
	}
	await expect(target).toBeFocused();
	await page.keyboard.press('Enter');
}

export async function expectThemeMenuClosed(page: Page): Promise<void> {
	await expect(themeChoices(page)).toHaveCount(0);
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
