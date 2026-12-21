// Moving panels on the canvas: dragging, "Move to…", and an empty slot's two ways to fill it
// (#799). Dragging is pointer-only; "Move to…" and the empty slot's buttons are its keyboard paths.
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from '../../bdd';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { panelIds, pickMenuItem, was } from '../../pageLayouts';
import { openComic, stored } from '../../panelImages';
import { dragAndDrop, dragOver } from '../../pointer';
import { canvas, canvasPage, canvasPanel } from '../canvas';

const rightPanel = (page: Page) => page.getByRole('region', { name: m.inspector(), exact: true });
const outArea = (page: Page) =>
	canvas(page).getByRole('group', { name: m.notInComic(), exact: true });
const cellsOf = (page: Page, number: number) => canvasPage(page, number).locator('ol > li');
const linkTo = (scope: Locator, panelId: string) => scope.locator(`a[href$="/panel/${panelId}"]`);
/** Page `number`'s empty slot on the canvas. */
const emptyCell = (page: Page, number: number) =>
	cellsOf(page, number).filter({ hasText: m.emptySlot() });

/** Opens the comic and records its panels as made, for "the panel that was n". */
async function ready(page: Page, ctx: Ctx) {
	await openComic(page, ctx);
	ctx.panelsAsMade ??= await panelIds(page, ctx);
}

/** The stored slots of page `number`. */
const slotsOf = async (page: Page, ctx: Ctx, number: number) =>
	(await stored(page, ctx)).pages?.[number - 1]?.slots;

/** Waits for the stored pages to change from what they were before `act`. */
async function changingPages(page: Page, ctx: Ctx, act: () => Promise<void>) {
	const before = JSON.stringify((await stored(page, ctx)).pages ?? null);
	await act();
	await expect
		.poll(async () => JSON.stringify((await stored(page, ctx)).pages ?? null))
		.not.toBe(before);
}

// REQ-799-1, REQ-799-2

When(
	"I drag panel {int} on the canvas onto page {int}'s empty slot",
	async ({ page, ctx }, panel: number, number: number) => {
		await ready(page, ctx);
		await changingPages(page, ctx, () =>
			dragAndDrop(page, canvasPanel(page, panel), emptyCell(page, number)),
		);
	},
);

When(
	'I drag panel {int} on the canvas onto panel {int}',
	async ({ page, ctx }, panel: number, onto: number) => {
		await ready(page, ctx);
		await changingPages(page, ctx, () =>
			dragAndDrop(page, canvasPanel(page, panel), canvasPanel(page, onto)),
		);
	},
);

Then(
	'page 1 holds the panels that were 1 and 3, and page 3 has no panels',
	async ({ page, ctx }) => {
		await expect.poll(() => slotsOf(page, ctx, 1)).toEqual([was(ctx, 1), was(ctx, 3)]);
		await expect.poll(() => slotsOf(page, ctx, 3)).toEqual([null]);
		await expect(linkTo(cellsOf(page, 1).nth(1), was(ctx, 3))).toHaveCount(1);
		await expect(emptyCell(page, 3)).toHaveCount(1);
	},
);

Then('page 1 holds the panel that was 3 and page 3 the one that was 1', async ({ page, ctx }) => {
	await expect.poll(() => slotsOf(page, ctx, 1)).toEqual([was(ctx, 3)]);
	await expect.poll(() => slotsOf(page, ctx, 3)).toEqual([was(ctx, 1)]);
	await expect(linkTo(cellsOf(page, 1), was(ctx, 3))).toHaveCount(1);
	await expect(linkTo(cellsOf(page, 3), was(ctx, 1))).toHaveCount(1);
});

// REQ-799-3

When(
	'I drag panel {int} on the canvas into "Not in comic"',
	async ({ page, ctx }, panel: number) => {
		await ready(page, ctx);
		// The area shows once a drag has begun, even with no panel out of the comic yet.
		await changingPages(page, ctx, () =>
			dragAndDrop(page, canvasPanel(page, panel), outArea(page)),
		);
	},
);

Then('its slot is empty and it has no number', async ({ page, ctx }) => {
	await expect(emptyCell(page, 2)).toHaveCount(1);
	await expect(linkTo(outArea(page), was(ctx, 2))).toHaveCount(1);
	await expect(canvasPanel(page, 2)).toHaveAttribute('href', new RegExp(`/panel/${was(ctx, 3)}$`));
	await expect(canvasPanel(page, 3)).toHaveCount(0);
});

When('I drag it back onto the empty slot', async ({ page, ctx }) => {
	await changingPages(page, ctx, () =>
		dragAndDrop(page, linkTo(outArea(page), was(ctx, 2)), emptyCell(page, 2)),
	);
});

Then('it is panel 2 again', async ({ page, ctx }) => {
	await expect(canvasPanel(page, 2)).toHaveAttribute('href', new RegExp(`/panel/${was(ctx, 2)}$`));
	await expect(outArea(page)).toHaveCount(0);
});

// REQ-799-4

When(
	'I drag panel {int} on the canvas over panel {int}',
	async ({ page, ctx }, panel: number, over: number) => {
		await ready(page, ctx);
		await dragOver(page, canvasPanel(page, panel), canvasPanel(page, over));
	},
);

Then("panel {int}'s slot says {string}", async ({ page }, panel: number, words: string) => {
	expect(words).toBe(m.dropHere());
	// `has` is searched inside each item, so it starts from the page, not the canvas.
	const cell = canvas(page)
		.locator('li')
		.filter({
			has: page.getByRole('link', { name: m.panelNumber({ number: panel }), exact: true }),
		});
	await expect(cell.getByText(words, { exact: true })).toBeVisible();
	await expect(cell).toHaveAttribute('data-drop-target', '');
	// Only that one.
	await expect(canvas(page).getByText(words, { exact: true })).toHaveCount(1);
});

// REQ-799-5

When(
	'I select panel {int} on the canvas and choose {string} from its "Move to…" menu',
	async ({ page, ctx }, panel: number, place: string) => {
		await ready(page, ctx);
		await activate(page, canvasPanel(page, panel));
		await expect(canvasPanel(page, panel)).toHaveAttribute('aria-current', 'true');
		await changingPages(page, ctx, () =>
			pickMenuItem(
				page,
				rightPanel(page).getByRole('button', {
					name: m.movePanelTo({ number: panel }),
					exact: true,
				}),
				place,
			),
		);
	},
);

Then(
	'page 1 holds the panels that were 1 and 3, with focus on the moved panel',
	async ({ page, ctx }) => {
		await expect.poll(() => slotsOf(page, ctx, 1)).toEqual([was(ctx, 1), was(ctx, 3)]);
		await expect(linkTo(cellsOf(page, 1).nth(1), was(ctx, 3))).toBeFocused();
	},
);

// REQ-799-6, REQ-799-7

When(
	`I select page 1's empty slot on the canvas and move panel {int} into it with "Move a panel here"`,
	async ({ page, ctx }, panel: number) => {
		await ready(page, ctx);
		await changingPages(page, ctx, () =>
			pickMenuItem(
				page,
				canvasPage(page, 1).getByRole('button', {
					name: m.movePanelHereSlot({ slot: 2 }),
					exact: true,
				}),
				m.panelNumber({ number: panel }),
			),
		);
	},
);

Then(
	'panel {int} fills slot {int} on the canvas, with focus on it',
	async ({ page, ctx }, panel: number, slot: number) => {
		await expect(linkTo(cellsOf(page, 1).nth(slot - 1), was(ctx, panel))).toBeFocused();
		await expect(
			cellsOf(page, 1)
				.nth(slot - 1)
				.locator('a'),
		).toHaveAccessibleName(m.panelNumber({ number: panel }));
	},
);

When(
	`I select page 1's empty slot on the canvas, press "Add panel here" and add the panel`,
	async ({ page, ctx }) => {
		await ready(page, ctx);
		const before = (await panelIds(page, ctx)).length;
		await activate(
			page,
			canvasPage(page, 1).getByRole('button', {
				name: m.addPanelHereSlot({ slot: 2 }),
				exact: true,
			}),
		);
		await expect(page.getByLabel(m.addPanelInstruction(), { exact: true })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(
			page.getByRole('button', { name: m.addPanel(), exact: true }).last(),
		).toBeFocused();
		await page.keyboard.press('Enter');
		await expect.poll(async () => (await panelIds(page, ctx)).length).toBe(before + 1);
	},
);

Then('the new panel fills slot 2 on the canvas, with focus on it', async ({ page, ctx }) => {
	const added = (await panelIds(page, ctx)).find((id) => !ctx.panelsAsMade!.includes(id));
	expect(added, 'a panel was added').toBeDefined();
	await expect.poll(() => slotsOf(page, ctx, 1)).toEqual([was(ctx, 1), added]);
	await expect(linkTo(cellsOf(page, 1).nth(1), added!)).toHaveCount(1);
	// Focus is on the new panel: its link, where the storyboard's popup was.
	await expect
		.poll(() =>
			page.evaluate(() => (document.activeElement as HTMLAnchorElement | null)?.href ?? ''),
		)
		.toMatch(new RegExp(`/panel/${added}$`));
});
