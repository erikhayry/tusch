// Dragging a panel's thumbnail in the storyboard with the pointer (REQ-713).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { stored } from '../../panelImages';
import { movePanel, Pages, panelIds, parsePlace, trayIds, was } from '../../pageLayouts';
import { dragAndDrop, dragOver } from '../../pointer';
import { UPRIGHT } from '../../safeArea';
import { WorkspacePage } from '../pages/workspacePage';
import { pickTab } from '../tabs';

/** The slot or tray a place names: the cell of a grid, or the one "Not in comic" area (#892). */
function placeOf(page: Page, place: string): Locator {
	const pages = new Pages(page);
	if (place === 'Not in comic') {
		return pages.out;
	}
	const { page: number, slot } = parsePlace(place);
	return slot === undefined
		? pages.out
		: pages
				.grid(number)
				.locator(':scope > li')
				.nth(slot - 1);
}

/** Panel `number`'s thumbnail, as made: the order a move may have changed. */
async function thumbOfPanel(page: Page, ctx: Ctx, number: number) {
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	const thumb = new Pages(page).thumbOf(was(ctx, number));
	await expect(thumb).toBeVisible();
	return thumb;
}

/** Every "Drop here" label in the storyboard. */
const dropLabels = (page: Page) =>
	new WorkspacePage(page).storyboard.getByText(m.dropHere(), { exact: true });

When('I drag panel {int} onto {string}', async ({ page, ctx }, number: number, place: string) => {
	await dragAndDrop(page, await thumbOfPanel(page, ctx, number), placeOf(page, place));
});

When(
	/^I drag the panel in page (\d+)'s tray onto "([^"]*)"$/,
	async ({ page, ctx }, pageNumber: string, place: string) => {
		const pages = new Pages(page);
		ctx.panelsAsMade ??= await panelIds(page, ctx);
		const ids = await trayIds(page, ctx, Number(pageNumber));
		expect(ids).toHaveLength(1);
		const thumb = pages.outThumbOf(ids[0]!);
		await expect(thumb).toBeVisible();
		await dragAndDrop(page, thumb, placeOf(page, place));
	},
);

When(
	'I drag panel {int} over {string} without dropping it',
	async ({ page, ctx }, number: number, place: string) => {
		await dragOver(page, await thumbOfPanel(page, ctx, number), placeOf(page, place));
		ctx.hovered = place;
	},
);

When(
	'I drag panel {int} onto the stage and drop it there',
	async ({ page, ctx }, number: number) => {
		await dragAndDrop(page, await thumbOfPanel(page, ctx, number), new WorkspacePage(page).stage);
	},
);

When(
	'I drag panel {int} onto {string} on a phone',
	async ({ page, ctx }, number: number, place: string) => {
		await page.setViewportSize(UPRIGHT.viewport);
		await gotoHydrated(page, ctx.comicUrl!);
		// The storyboard is in the Pages list on a phone (#810).
		await pickTab(page, m.pagesTab);
		await dragAndDrop(page, await thumbOfPanel(page, ctx, number), placeOf(page, place));
	},
);

Then('that slot is outlined and says "Drop here"', async ({ page, ctx }) => {
	const slot = placeOf(page, ctx.hovered!);
	await expect(slot).toHaveAttribute('data-drop-target');
	await expect(slot.getByText(m.dropHere(), { exact: true })).toBeVisible();
});

Then('no other slot or tray says "Drop here"', async ({ page, ctx }) => {
	await expect(placeOf(page, ctx.hovered!).getByText(m.dropHere())).toBeVisible();
	await expect(dropLabels(page)).toHaveCount(1);
});

Then('no slot or tray says "Drop here"', async ({ page }) => {
	await expect(new Pages(page).all.first()).toBeVisible();
	await expect(dropLabels(page)).toHaveCount(0);
});

Then('every page holds one panel, in the order they were made', async ({ page, ctx }) => {
	const pages = new Pages(page);
	const count = (await panelIds(page, ctx)).length;
	await expect(pages.all).toHaveCount(count);
	for (let number = 1; number <= count; number++) {
		await expect(pages.thumbs(pages.grid(number))).toHaveCount(1);
		await expect(pages.grid(number).locator(`a[href$="/panel/${was(ctx, number)}"]`)).toHaveCount(
			1,
		);
	}
});

Then(
	'I can still move panel {int} to {string}',
	async ({ page, ctx }, number: number, place: string) => {
		await movePanel(page, ctx, number, place);
		const { page: at } = parsePlace(place);
		// On a phone the Pages list is a closed sheet by now, so the stored pages say where it went.
		const { slot } = parsePlace(place);
		await expect
			.poll(async () => (await stored(page, ctx)).pages?.[at - 1]?.slots[(slot ?? 1) - 1])
			.toBe(was(ctx, number));
	},
);
