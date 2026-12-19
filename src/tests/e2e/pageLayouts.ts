// Pages as a scenario reads them: the storyboard's pages, moving a panel with its Move menu,
// and page mode's layout picker (REQ-593, REQ-594, REQ-595).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from './bdd';
import { activate, tabTo } from './keyboard';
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

	tray(number: number) {
		return this.pageOf(number).getByRole('group', { name: m.pageTray({ number }), exact: true });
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
}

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
	// Each key waits for the highlight to move, so a lagging attribute can't make the loop overshoot.
	const items = page.getByRole('menuitem');
	const highlighted = page.locator('[role="menuitem"][data-highlighted]');
	const total = await items.count();
	for (
		let step = 0;
		step < total && (await item.getAttribute('data-highlighted')) === null;
		step++
	) {
		const current = (await highlighted.count()) === 0 ? null : await highlighted.innerText();
		await page.keyboard.press('ArrowDown');
		await expect(highlighted).toHaveCount(1);
		if (current !== null) {
			await expect(highlighted).not.toHaveText(current);
		}
	}
	await expect(item).toHaveAttribute('data-highlighted', /.*/);
	await page.keyboard.press('Enter');
}

/** Picks `place` in panel `number`'s Move menu by keyboard, and waits for the write. */
export async function movePanel(page: Page, ctx: Ctx, number: number, place: string) {
	await openComic(page, ctx);
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	const before = JSON.stringify((await stored(page, ctx)).pages ?? null);
	await pickMenuItem(
		page,
		page.getByRole('button', { name: m.movePanelTo({ number }), exact: true }),
		placeItem(place),
	);
	await expect
		.poll(async () => JSON.stringify((await stored(page, ctx)).pages ?? null))
		.not.toBe(before);
}

/** The stored value of each layout a scenario names. */
const LAYOUT_VALUES: Record<string, string> = {
	'1 panel': 'one',
	'2 stacked': 'two-stacked',
	'2 side by side': 'two-side-by-side',
	'1 big and 2 small': 'big-and-two-small',
	'4 in a grid': 'four-grid',
};

/** Page mode's layout picker, a group of toggle buttons. */
export const layoutPicker = (page: Page) =>
	page.getByRole('main').getByRole('group', { name: m.layout(), exact: true });

/** Opens page `number` in page mode with its "Edit page" link in the storyboard. */
export async function openPageMode(page: Page, ctx: Ctx, number: number) {
	await openComic(page, ctx);
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	await activate(page, page.getByRole('link', { name: m.editPageNumber({ number }), exact: true }));
	await expect(
		page.getByRole('heading', { level: 1, name: m.pageNumber({ number }), exact: true }),
	).toBeVisible();
}

/** Page `number`'s canvas in page mode, and the button that picks panel `panel` on it. */
export const pageCanvas = (page: Page, number = 1) =>
	page.getByLabel(m.pagePanels({ number }), { exact: true });
// While its image is being made, the panel's name starts with the drawing mark (REQ-738-1).
export const canvasPanel = (page: Page, panel: number, number = 1) =>
	pageCanvas(page, number).getByRole('button', {
		name: new RegExp(
			`^(?:${escapeRegExp(m.drawingNow())} )?${escapeRegExp(m.panelNumber({ number: panel }))}$`,
		),
	});

/** Picks panel `panel` on page 1's canvas by keyboard, which opens its inspector. */
export async function pickOnCanvas(page: Page, panel: number) {
	await activate(page, canvasPanel(page, panel));
	await expect(canvasPanel(page, panel)).toHaveAttribute('aria-pressed', 'true');
}

/** Picks `layout` by keyboard: Tab to the group's one stop, then the arrow keys to it. */
export async function chooseLayout(page: Page, layout: string) {
	const picker = layoutPicker(page);
	const target = picker.getByRole('button', { name: layout, exact: true });
	await expect(target).toBeVisible();
	await tabTo(page, picker.locator('button[tabindex="0"]'));
	for (let step = 0; step < 6; step++) {
		if (await target.evaluate((element) => element === document.activeElement)) {
			break;
		}
		await page.keyboard.press('ArrowRight');
	}
	await expect(target).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(target).toHaveAttribute('aria-pressed', 'true');
}

/** Sets page `number`'s layout in page mode, saves it and goes back to the storyboard. */
export async function setPageLayout(page: Page, ctx: Ctx, number: number, layout: string) {
	await openPageMode(page, ctx, number);
	await chooseLayout(page, layout);
	await activate(page, page.getByRole('button', { name: m.save(), exact: true }));
	await expect
		.poll(async () => (await stored(page, ctx)).pages?.[number - 1]?.layout)
		.toBe(LAYOUT_VALUES[layout]);
	await activate(page, page.getByRole('link', { name: m.backToStoryboard(), exact: true }));
	await expect(new Pages(page).pageOf(number)).toBeVisible();
}
