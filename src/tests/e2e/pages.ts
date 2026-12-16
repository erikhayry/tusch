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

/** The layout as stored on a page, by the label a scenario names. */
export const LAYOUT_VALUES: Record<keyof typeof LAYOUTS, string> = {
	'1 panel': 'one',
	'2 stacked': 'two-stacked',
	'2 side by side': 'two-side-by-side',
	'1 big and 2 small': 'big-and-two-small',
	'4 in a grid': 'four-grid',
};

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

export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches a message with one number in it, whatever the number (7 stands in, then becomes `\\d+`). */
export const anyNumber = (message: (n: number) => string) =>
	new RegExp(`^${escapeRegExp(message(7)).replace('7', '\\d+')}$`);

/**
 * The Pages card (REQ-593, REQ-594), as the tests read it. Each page is a `group` that holds its
 * layout select, a grid and its rows.
 *
 * - The grid is made of cells: list items with no "Delete panel n" button. A cell holds a link to
 *   its panel (the thumbnail) or the text "Empty", and nothing else that links; cells come in slot order.
 * - A row is a list item with a "Delete panel n" button and a "Move panel n to" select, one for each
 *   panel that is in a slot (in slot order) and then each panel on the page's side. A row has no link.
 * - A page with no panels has a "Delete page n" button.
 */
export const pageGroup = (page: Page, number: number): Locator =>
	page.getByRole('group').filter({ has: pageLayoutSelect(page, number) });

const deleteButtons = (scope: Page | Locator) =>
	scope.getByRole('button', { name: anyNumber((number) => m.deletePanel({ number })) });

/** A panel's thumbnail link in the Pages card, wherever it is: found by the panel's id. */
export const cardPanelLink = (page: Page, panelId: string): Locator =>
	page
		.getByRole('group')
		.filter({ has: pageCount(page) })
		.locator(`a[href$="/${panelId}"]`);

/** The panel rows on the comic page, or only those in `scope` (one page's group). */
export const panelRows = (page: Page, scope: Page | Locator = page): Locator =>
	scope
		.getByRole('listitem')
		.filter({ has: deleteButtons(page) })
		.filter({ hasNot: page.getByRole('listitem') });

const gridCells = (page: Page, group: Locator) =>
	group
		.getByRole('listitem')
		.filter({ hasNot: deleteButtons(page) })
		.filter({ hasNot: page.getByRole('listitem') });

/** The cells of page `number`'s grid. */
export const pageCells = (page: Page, number: number): Locator =>
	gridCells(page, pageGroup(page, number));

/** The panel's link inside a page: found by the panel's id, which its address ends with. */
export const panelLink = (scope: Locator, panelId: string): Locator =>
	scope.locator(`a[href$="/${panelId}"]`);

/** A panel, or `null` for a slot that stays empty. */
type Held = { id: string } | null;

/** The ids of the comic's panels as stored, in order: a panel's number is its place here. */
async function storedPanelIds(page: Page): Promise<string[]> {
	const comicId = /\/comic\/([^/?#]+)/.exec(new URL(page.url()).pathname)?.[1];
	return page.evaluate((id) => {
		const { comics } = JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}');
		const comic = comics.find((found: { id: string }) => found.id === id);
		return (comic?.panels ?? []).map((panel: { id: string }) => panel.id);
	}, comicId);
}

/** The number a row's "Move panel n to" select names. */
async function rowNumber(row: Locator): Promise<number> {
	const label = await row
		.getByRole('combobox')
		.first()
		.evaluate((element) => (element as HTMLSelectElement).labels?.[0]?.textContent ?? '');
	return Number(/\d+/.exec(label)?.[0]);
}

/** The panel numbers of page `number`'s rows, in order. */
async function rowNumbers(page: Page, number: number): Promise<number[]> {
	const rows = panelRows(page, pageGroup(page, number));
	const numbers: number[] = [];
	for (let index = 0; index < (await rows.count()); index++) {
		numbers.push(await rowNumber(rows.nth(index)));
	}
	return numbers;
}

/** Page `number` has exactly these slots, in order: the panel in each, or an empty slot. */
export async function expectSlots(page: Page, number: number, slots: Held[]) {
	await expect(pageGroup(page, number)).toBeVisible();
	const cells = pageCells(page, number);
	await expect(cells).toHaveCount(slots.length);
	for (const [index, held] of slots.entries()) {
		const cell = cells.nth(index);
		if (held) {
			await expect(panelLink(cell, held.id)).toHaveCount(1);
		} else {
			await expect(cell.getByText(m.emptySlot(), { exact: true })).toBeVisible();
			await expect(cell.getByRole('link')).toHaveCount(0);
		}
	}
}

/** The numbers the panels have now, which follow the pages. */
async function numbersOf(page: Page, panels: { id: string }[]): Promise<number[]> {
	const ids = await storedPanelIds(page);
	return panels.map(({ id }) => ids.indexOf(id) + 1);
}

/** Page `number` has exactly these panels on its side, in order: the rows after its slots' rows. */
export async function expectSide(page: Page, number: number, panels: { id: string }[]) {
	await expect(pageGroup(page, number)).toBeVisible();
	const slotted = await pageCells(page, number).getByRole('link').count();
	const expected = await numbersOf(page, panels);
	await expect.poll(async () => (await rowNumbers(page, number)).slice(slotted)).toEqual(expected);
}

/** Page `number` holds exactly these panels, slots first and then its side: one row each. */
export async function expectHolds(page: Page, number: number, panels: { id: string }[]) {
	await expect(pageGroup(page, number)).toBeVisible();
	const expected = await numbersOf(page, panels);
	await expect.poll(() => rowNumbers(page, number)).toEqual(expected);
}

/** Every slot of page `number` is empty and nothing is on its side. */
export async function expectNoPanels(page: Page, number: number) {
	await expect(pageGroup(page, number)).toBeVisible();
	await expect(panelRows(page, pageGroup(page, number))).toHaveCount(0);
	await expect(pageCells(page, number).getByRole('link')).toHaveCount(0);
	await expect(pageCells(page, number).first()).toBeVisible();
}

/** The row of the panel with `panelId` on page `number`. */
export async function rowOfPanel(page: Page, number: number, panelId: string): Promise<Locator> {
	const [panelNumber] = await numbersOf(page, [{ id: panelId }]);
	return panelRows(page, pageGroup(page, number)).filter({
		has: moveSelect(page, panelNumber),
	});
}

/** Page `number`'s grid in a wide screen: cell `index` as a box, to compare where cells sit. */
export async function cellBox(page: Page, number: number, index: number) {
	const cell = pageCells(page, number).nth(index);
	await expect(cell).toBeVisible();
	const box = await cell.boundingBox();
	expect(box, `cell ${index + 1} of page ${number} is laid out`).not.toBeNull();
	return box ?? { x: 0, y: 0, width: 0, height: 0 };
}

/** How many pages the Pages card lists: one layout select each. */
export const pageCount = (page: Page) =>
	page.getByRole('combobox', { name: anyNumber((number) => m.pageLayout({ page: number })) });

/** Where a scenario moves a panel to: "Page 2, slot 1" or "Page 1, on the side", as the option reads. */
export function destinationLabel(text: string): string {
	const slot = /^Page (\d+), slot (\d+)$/.exec(text);
	if (slot) {
		return m.moveToSlot({ page: Number(slot[1]), slot: Number(slot[2]) });
	}
	const side = /^Page (\d+), on the side$/.exec(text);
	if (side) {
		return m.moveToSide({ page: Number(side[1]) });
	}
	throw new Error(`No place to move a panel is called "${text}"`);
}

export const moveSelect = (scope: Page | Locator, number: number): Locator =>
	scope.getByRole('combobox', { name: m.movePanelTo({ number }), exact: true });

/** The pages as stored, whatever their shape: to see that a move has been written. */
async function storedState(page: Page, comicId: string): Promise<string> {
	return page.evaluate((id) => {
		const { comics } = JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}');
		const comic = comics.find((found: { id: string }) => found.id === id);
		return JSON.stringify({
			panels: comic?.panels?.map((panel: { id: string }) => panel.id),
			pages: comic?.pages,
		});
	}, comicId);
}

/** On the comic page: choose `destination` for panel `number`, press "Move panel n" and wait for the write. */
export async function movePanel(page: Page, comicId: string, number: number, destination: string) {
	const select = moveSelect(page, number);
	await expect(select).toBeVisible();
	const before = await storedState(page, comicId);
	await chooseOption(page, select, destinationLabel(destination));
	await activate(page, page.getByRole('button', { name: m.movePanel({ number }), exact: true }));
	await expect.poll(() => storedState(page, comicId)).not.toBe(before);
}

/** The number (position in the comic) of the panel on the side of page `number`: its last row. */
export async function sidePanelNumber(page: Page, number: number) {
	const rows = panelRows(page, pageGroup(page, number));
	const slotted = await pageCells(page, number).getByRole('link').count();
	await expect(rows).toHaveCount(slotted + 1);
	return rowNumber(rows.last());
}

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

/**
 * Rewrite a comic's stored snapshot the way the app saved it before pages held their own panels:
 * snapshot version 1 and, per page, only its layout (panels filled the pages in order). The
 * version is written as a literal on purpose: it is the old one, whatever the app writes now.
 */
export async function saveAsBeforePagesOwnedPanels(page: Page, comicId: string, layout: string) {
	const value = LAYOUT_VALUES[layout as keyof typeof LAYOUT_VALUES];
	await page.evaluate(
		({ id, stored }) => {
			const snapshot = JSON.parse(localStorage.getItem('comics_db') ?? '{}');
			const comic = snapshot.comics.find((found: { id: string }) => found.id === id);
			comic.pages = [{ layout: stored }];
			snapshot.version = 1;
			localStorage.setItem('comics_db', JSON.stringify(snapshot));
		},
		{ id: comicId, stored: value },
	);
}
