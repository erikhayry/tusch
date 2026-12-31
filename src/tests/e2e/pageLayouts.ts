// Pages as a scenario reads them: the storyboard's pages, moving a panel with its Move menu,
// and page mode's layout picker.
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from './bdd';
import { arrowTo, activate, tabTo } from './keyboard';
import { escapeRegExp, openComic, stored } from './panelImages';
import { WorkspacePage } from './workspace/pages/workspacePage';

/** The storyboard's pages, each found by its heading. */
export class Pages {
	readonly workspace: WorkspacePage;
	constructor(readonly page: Page) {
		this.workspace = new WorkspacePage(page);
	}

	get all() {
		return this.workspace.storyboard.getByRole('listitem', {
			name: new RegExp(`^${m.pageNumber({ number: 0 }).replace('0', '\\d+')}$`),
		});
	}

	pageOf(number: number) {
		return this.workspace.storyboard.getByRole('listitem', {
			name: m.pageNumber({ number }),
			exact: true,
		});
	}

	grid(number: number) {
		return this.pageOf(number).getByRole('list', { name: m.pageSlots({ number }), exact: true });
	}

	/** The one "Not in comic" area under the pages, which holds every page's tray (#892). */
	get out() {
		return this.workspace.storyboard.getByRole('group', { name: m.notInComic(), exact: true });
	}

	/** The panel thumbnails in a page's slots, or in its tray. */
	thumbs(scope: ReturnType<Page['locator']>) {
		return scope.getByRole('link', {
			name: new RegExp(`^${m.panelNumber({ number: 0 }).replace('0', '\\d+')}\\b`),
		});
	}

	/** A panel's thumbnail, by its id. */
	thumbOf(panelId: string) {
		return this.workspace.storyboard.locator(`a[href$="/panel/${panelId}"]`);
	}

	/**
	 * A panel's thumbnail in "Not in comic". Found there, not anywhere in the list: just after a
	 * move the slot it left can still hold a copy, which goes away under a drag (#964).
	 */
	outThumbOf(panelId: string) {
		return this.out.locator(`a[href$="/panel/${panelId}"]`);
	}
}

/**
 * The panels in page `number`'s tray, as stored: the Pages list shows every page's tray in its one
 * "Not in comic" area (#892).
 */
export const trayIds = async (page: Page, ctx: Ctx, number: number) =>
	(await stored(page, ctx)).pages?.[number - 1]?.side ?? [];

/** The panel ids in reading order, as stored. */
export const panelIds = async (page: Page, ctx: Ctx) =>
	(await stored(page, ctx)).panels.map(({ id }) => id);

/**
 * "The panel that was n": the ids as they were before the first page change, kept in
 * `ctx.panelsAsMade`, or else as the last step that added or deleted a panel saw them.
 */
export const was = (ctx: Ctx, number: number) => {
	const id = (ctx.panelsAsMade ?? (ctx.before as string[] | undefined))?.[number - 1];
	expect(id, `panel ${number} was recorded`).toBeDefined();
	return id!;
};

/** "Page 1, slot 2" or "Page 1, not in comic": the page, and the slot unless it is the tray. */
export const parsePlace = (place: string) => {
	const match = /^Page (\d+), (?:slot (\d+)|not in comic)$/.exec(place);
	expect(match, `a place: ${place}`).not.toBeNull();
	const [, page, slot] = match!;
	return { page: Number(page), slot: slot === undefined ? undefined : Number(slot) };
};

/** A place as the Move menu's item. */
const placeItem = (place: string) => {
	const { page, slot } = parsePlace(place);
	return slot === undefined ? m.placeTray({ page }) : m.placeSlot({ page, slot });
};

/** Opens a Kit menu from `trigger` and picks the item named `name`, by keyboard. */
export async function pickMenuItem(page: Page, trigger: Locator, name: string) {
	await activate(page, trigger);
	const item = page.getByRole('menuitem', { name, exact: true });
	await expect(item).toBeVisible();
	// The Kit moves focus into the menu after it draws: a key pressed before that is lost, and
	// one pressed before the last move landed runs past the item (#904). So each press waits for
	// the highlight to move, and the walk stops at once when it passes the item or stands still.
	const menu = await item.evaluateHandle((el) => el.closest('[role="menu"]') ?? el);
	await page.waitForFunction((box) => box.contains(document.activeElement), menu);
	const highlighted = () =>
		menu.evaluate((box) => {
			const items = [...box.querySelectorAll('[role="menuitem"]')];
			return items.findIndex((el) => el.hasAttribute('data-highlighted'));
		});
	const target = await item.evaluate((el) =>
		[...(el.closest('[role="menu"]')?.querySelectorAll('[role="menuitem"]') ?? [])].indexOf(el),
	);
	for (let step = 0; step < 40; step++) {
		const now = await highlighted();
		if (now === target) {
			await page.keyboard.press('Enter');
			await expect(item).toBeHidden();
			return;
		}
		if (now > target) {
			throw new Error(`Passed the menu item "${name}"`);
		}
		await page.keyboard.press('ArrowDown');
		await expect
			.poll(highlighted, { message: `the highlight to move toward "${name}"`, timeout: 2_000 })
			.not.toBe(now);
	}
	throw new Error(`Could not reach the menu item "${name}"`);
}

/**
 * Selects panel `number` in the Pages list, picks `place` in its settings' Move to… by keyboard
 * (#892), and waits for the write.
 */
export async function movePanel(page: Page, ctx: Ctx, number: number, place: string) {
	await openComic(page, ctx);
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	const before = JSON.stringify((await stored(page, ctx)).pages ?? null);
	const id = (await panelIds(page, ctx))[number - 1]!;
	const workspace = new WorkspacePage(page);
	await workspace.open(new Pages(page).thumbOf(id));
	await expect(page).toHaveURL(new RegExp(`/panel/${id}$`));
	// Every page on the canvas is between the list and the right panel, so a fourth panel moved
	// from page to page is more than the usual number of Tab presses away.
	await tabTo(page, moveButton(page), 200);
	await pickMenuItem(page, moveButton(page), placeItem(place));
	await expect
		.poll(async () => JSON.stringify((await stored(page, ctx)).pages ?? null))
		.not.toBe(before);
	// The store is written before the list redraws, so the next step would find the list as it
	// was (#964): wait for a panel taken out of the comic to show in "Not in comic".
	const out = ((await stored(page, ctx)).pages ?? []).some((each) => each.side?.includes(id));
	if (out) {
		await expect(new Pages(page).outThumbOf(id)).toBeVisible();
	}
	// The app gives focus to the panel where it landed, a moment after the write. A Tab pressed
	// before that is lost, and an Enter goes to the wrong place (#1135).
	await expect
		.poll(() =>
			page.evaluate(
				(href) => document.activeElement?.getAttribute('href')?.endsWith(href) ?? false,
				`/panel/${id}`,
			),
		)
		.toBe(true);
}

/** The stored value of each layout a scenario names. */
const LAYOUT_VALUES: Record<string, string> = {
	'1 panel': 'one',
	'2 stacked': 'two-stacked',
	'2 side by side': 'two-side-by-side',
	'1 big and 2 small': 'big-and-two-small',
	'4 in a grid': 'four-grid',
};

/** A layout picker, a group of toggle buttons. */
export const layoutPicker = (page: Page) =>
	page.getByRole('main').getByRole('group', { name: m.layout(), exact: true });

/** Picks `layout` by keyboard: Tab to the group's one stop, then the arrow keys to it. */
export async function chooseLayout(
	page: Page,
	layout: string,
	picker = layoutPicker(page),
	kept = true,
) {
	const target = picker.getByRole('button', { name: layout, exact: true });
	await expect(target).toBeVisible();
	await tabTo(page, picker.locator('button[tabindex="0"]'));
	await arrowTo(page, target);
	await page.keyboard.press('Enter');
	if (kept) {
		await expect(target).toHaveAttribute('aria-pressed', 'true');
	}
}

/** The selected panel's Move to… in its settings, named by its number or, out of the comic, not. */
export const moveButton = (page: Page) =>
	page.getByRole('region', { name: m.inspector(), exact: true }).getByRole('button', {
		name: new RegExp(
			`^(${escapeRegExp(m.movePanelTo({ number: 0 })).replace('0', '\\d+')}|${escapeRegExp(m.moveThisPanelTo())})$`,
		),
	});

/** Opens page `number`'s settings with its button in the Pages list (#892). */
export async function openPageSettings(page: Page, number: number) {
	const button = new WorkspacePage(page).storyboard.getByRole('link', {
		name: m.pageSettings({ number }),
		exact: true,
	});
	await activate(page, button);
	await expect(button).toHaveAttribute('aria-current', 'page');
}

/** Page `number`'s Delete page, in its settings in the right panel (#798, #892). */
export const deletePageButton = (page: Page, number: number) =>
	page
		.getByRole('region', { name: m.inspector(), exact: true })
		.getByRole('button', { name: m.deletePageNumber({ number }), exact: true });

/** Page `number`'s settings button on the canvas, beside its label, which selects the page (#890). */
export const pageSettingsOnCanvas = (page: Page, number: number) =>
	page
		.getByRole('group', { name: m.canvasLabel(), exact: true })
		.getByRole('link', { name: m.pageSettings({ number }), exact: true });

/**
 * Selects page `number` with its settings button on the canvas, opening the comic first when
 * elsewhere.
 */
export async function selectPage(page: Page, ctx: Ctx, number: number) {
	await openComic(page, ctx);
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	const button = pageSettingsOnCanvas(page, number);
	await activate(page, button);
	await expect(button).toHaveAttribute('aria-current', 'true');
}

/** The right panel's layout picker for page `number` (#798). */
export const pageLayoutPicker = (page: Page, number: number) =>
	page
		.getByRole('region', { name: m.inspector(), exact: true })
		.getByRole('group', { name: m.pageLayoutOf({ number }), exact: true });

/** Waits until page `number`'s stored layout is `layout`, as a scenario names it. */
export async function storedLayoutIs(page: Page, ctx: Ctx, number: number, layout: string) {
	await expect
		.poll(async () => (await stored(page, ctx)).pages?.[number - 1]?.layout ?? 'one')
		.toBe(LAYOUT_VALUES[layout]);
}

/** Sets page `number`'s layout from the right panel, where it applies at once (#798). */
export async function setPageLayout(page: Page, ctx: Ctx, number: number, layout: string) {
	await selectPage(page, ctx, number);
	await chooseLayout(page, layout, pageLayoutPicker(page, number), !ctx.cannotSave);
	if (!ctx.cannotSave) {
		await storedLayoutIs(page, ctx, number, layout);
	}
}
