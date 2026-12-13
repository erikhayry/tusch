import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { gotoHydrated } from './gotoHydrated';
import { activate, chooseOption } from './keyboard';

/** The page layouts a scenario names, by the label the user reads. */
export const LAYOUTS = {
	'1 panel': () => m.layoutOne(),
	'2 stacked': () => m.layoutTwoStacked(),
	'2 side by side': () => m.layoutTwoSideBySide(),
	'1 big and 2 small': () => m.layoutBigAndTwoSmall(),
	'4 in a grid': () => m.layoutFourGrid(),
} as const;

export function layoutLabel(name: string): string {
	const label = LAYOUTS[name as keyof typeof LAYOUTS];
	if (!label) {
		throw new Error(`No page layout is called "${name}"`);
	}
	return label();
}

/** The Pages card's layout choice for page `number`: a native select. */
export const pageLayoutSelect = (page: Page, number: number): Locator =>
	page.getByRole('combobox', { name: m.pageLayout({ page: number }), exact: true });

export const savePagesButton = (page: Page) =>
	page.getByRole('button', { name: m.savePages(), exact: true });

/** The label of the layout chosen for page `number`. */
export function selectedLayout(page: Page, number: number): Promise<string> {
	return pageLayoutSelect(page, number).evaluate(
		(element) => (element as HTMLSelectElement).selectedOptions[0]?.textContent?.trim() ?? '',
	);
}

/** What a page "holds", as the Pages card words it: "Holds panels 1, 2 and 3" (REQ-496). */
export function holdsText(panels: number[]): string {
	if (panels.length === 1) {
		return m.pageHoldsOne({ panel: panels[0] });
	}
	const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });
	return m.pageHoldsMany({ panels: list.format(panels.map(String)) });
}

export const holdsLocator = (page: Page, panels: number[]) =>
	page.getByText(holdsText(panels), { exact: true });

/** The pages as stored: the optional `pages` list on the comic, whatever its layouts are called. */
export function storedPages(
	page: Page,
	comicId: string,
): Promise<{ layout?: string }[] | undefined> {
	return page.evaluate((id) => {
		const { comics } = JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}');
		return comics.find((comic: { id: string }) => comic.id === id)?.pages;
	}, comicId);
}

/** Choose page `number`'s layout on the comic page with the keyboard, save, and wait for the write. */
export async function setPageLayout(page: Page, comicId: string, number: number, layout: string) {
	await gotoHydrated(page, `/comic/${comicId}`);
	// Fail here, clearly, when the card is missing, instead of tabbing 80 times.
	await expect(pageLayoutSelect(page, number)).toBeVisible();
	await chooseOption(page, pageLayoutSelect(page, number), layoutLabel(layout));
	await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
	await activate(page, savePagesButton(page));
	// The save is a local command: wait until it is stored, or a navigation can outrun it.
	await expect
		.poll(async () => (await storedPages(page, comicId))?.[number - 1]?.layout)
		.toBeDefined();
}
