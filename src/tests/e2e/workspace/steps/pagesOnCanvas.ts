// Pages and layouts on the canvas, and panels out of the comic (#798).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from '../../bdd';
import { Given, Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { chooseLayout, Pages, panelIds, selectPage, storedLayoutIs, was } from '../../pageLayouts';
import { openPanel, stored } from '../../panelImages';
import { canvas, canvasPage, canvasPanel } from '../canvas';

const rightPanel = (page: Page) => page.getByRole('region', { name: m.inspector(), exact: true });

/** The one "Not in comic" area on the canvas, under the cover. */
const outArea = (page: Page) =>
	canvas(page).getByRole('group', { name: m.notInComic(), exact: true });

/** The link to a panel by its id, in `scope`. */
const linkTo = (scope: ReturnType<Page['locator']>, panelId: string) =>
	scope.locator(`a[href$="/panel/${panelId}"]`);

/** Waits for the stored pages to change from what they were before `act`. */
async function changingPages(page: Page, ctx: Ctx, act: () => Promise<void>) {
	const before = JSON.stringify((await stored(page, ctx)).pages ?? null);
	await act();
	await expect
		.poll(async () => JSON.stringify((await stored(page, ctx)).pages ?? null))
		.not.toBe(before);
}

/** Selects panel `number` and presses "Take out of the comic" in the right panel. */
export async function takeOut(page: Page, ctx: Ctx, number: number) {
	await openPanel(page, ctx, number);
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	await changingPages(page, ctx, () =>
		activate(page, rightPanel(page).getByRole('button', { name: m.takeOutOfComic(), exact: true })),
	);
}

// REQ-798-1

When(
	'I select panel {int} and choose {string} as {string}',
	async ({ page, ctx }, number: number, layout: string, label: string) => {
		await openPanel(page, ctx, number);
		ctx.panelsAsMade ??= await panelIds(page, ctx);
		await chooseLayout(
			page,
			layout,
			rightPanel(page).getByRole('group', { name: label, exact: true }),
		);
	},
);

Then(
	'page {int} on the canvas shows panel {int} and an empty slot side by side at once, with no Save step',
	async ({ page, ctx }, number: number, panel: number) => {
		const cells = canvasPage(page, number).locator('ol > li');
		await expect(cells).toHaveCount(2);
		await expect(linkTo(cells.nth(0), was(ctx, panel))).toHaveCount(1);
		await expect(cells.nth(1).getByText(m.emptySlot(), { exact: true })).toBeVisible();
		const [first, second] = [await cells.nth(0).boundingBox(), await cells.nth(1).boundingBox()];
		expect(Math.abs(second!.y - first!.y)).toBeLessThanOrEqual(2);
		expect(second!.x).toBeGreaterThanOrEqual(first!.x + first!.width - 1);
		// Kept already, with nothing to save.
		await storedLayoutIs(page, ctx, number, '2 side by side');
		await expect(page.getByRole('button', { name: m.save(), exact: true })).toHaveCount(0);
	},
);

Then('page {int} still holds panel {int}', async ({ page, ctx }, number: number, panel: number) => {
	await expect(linkTo(canvasPage(page, number), was(ctx, panel))).toHaveCount(1);
	await expect(canvasPanel(page, panel)).toHaveAttribute(
		'href',
		new RegExp(`/panel/${was(ctx, panel)}$`),
	);
});

// REQ-798-3

Then(
	/^page (\d+) holds panel 1, and the other panel is in "Not in comic"$/,
	async ({ page, ctx }, number: string) => {
		const cells = canvasPage(page, Number(number)).locator('ol > li');
		await expect(cells).toHaveCount(1);
		await expect(linkTo(cells, was(ctx, 1))).toHaveCount(1);
		await expect(linkTo(outArea(page), was(ctx, 2))).toHaveCount(1);
	},
);

// REQ-798-4

When(
	'I select panel {int} and press "Take out of the comic"',
	async ({ page, ctx }, number: number) => {
		await takeOut(page, ctx, number);
	},
);

Given('I took panel {int} out of the comic', async ({ page, ctx }, number: number) => {
	await takeOut(page, ctx, number);
});

Then(
	'its page shows an empty slot, the panel is in "Not in comic" under its title with no number, and the panel that was 3 is now panel 2',
	async ({ page, ctx }) => {
		await expect(canvasPage(page, 2).getByText(m.emptySlot(), { exact: true })).toBeVisible();
		const out = linkTo(outArea(page), was(ctx, 2));
		const title = (await stored(page, ctx)).panels.find(
			({ id }) => id === was(ctx, 2),
		)?.editorialTitle;
		expect(title, 'the panel has a title').toBeTruthy();
		await expect(out).toHaveText(title!);
		await expect(out).not.toHaveText(/\d+ of \d+|^Panel \d+$/);
		await expect(canvasPanel(page, 2)).toHaveAttribute(
			'href',
			new RegExp(`/panel/${was(ctx, 3)}$`),
		);
		await expect(canvasPanel(page, 3)).toHaveCount(0);
	},
);

Then(
	'the right panel says {string} and offers {string}',
	async ({ page }, note: string, action: string) => {
		await expect(rightPanel(page).getByText(note, { exact: true })).toBeVisible();
		// The pressed button is gone: focus is on the one that replaced it.
		await expect(rightPanel(page).getByRole('button', { name: action, exact: true })).toBeFocused();
	},
);

// REQ-798-5

When('I select it in "Not in comic" and press "Put back in the comic"', async ({ page, ctx }) => {
	const link = linkTo(outArea(page), was(ctx, 2));
	await activate(page, link);
	await expect(link).toHaveAttribute('aria-current', 'true');
	await changingPages(page, ctx, () =>
		activate(page, rightPanel(page).getByRole('button', { name: m.putBackInComic(), exact: true })),
	);
});

Then(
	'it fills the empty slot on its own page, it is panel 2 again, and the panel after it is panel 3',
	async ({ page, ctx }) => {
		await expect(outArea(page)).toHaveCount(0);
		const cells = canvasPage(page, 2).locator('ol > li');
		await expect(cells).toHaveCount(1);
		await expect(linkTo(cells, was(ctx, 2))).toHaveCount(1);
		await expect(canvasPanel(page, 2)).toHaveAttribute(
			'href',
			new RegExp(`/panel/${was(ctx, 2)}$`),
		);
		await expect(canvasPanel(page, 3)).toHaveAttribute(
			'href',
			new RegExp(`/panel/${was(ctx, 3)}$`),
		);
		await expect(
			rightPanel(page).getByRole('button', { name: m.takeOutOfComic(), exact: true }),
		).toBeFocused();
	},
);

// REQ-798-6, REQ-798-7

When('I select page {int}', async ({ page, ctx }, number: number) => {
	await selectPage(page, ctx, number);
});

When('I select page {int} and delete it and confirm', async ({ page, ctx }, number: number) => {
	await selectPage(page, ctx, number);
	await activate(
		page,
		rightPanel(page).getByRole('button', { name: m.deletePageNumber({ number }), exact: true }),
	);
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toBeVisible();
	await activate(page, dialog.getByRole('button', { name: m.deletePage(), exact: true }));
	await expect(dialog).toHaveCount(0);
});

Then(
	'the comic has {int} pages, with focus on {string}',
	async ({ page, ctx }, count: number, name: string) => {
		await expect(new Pages(page).all).toHaveCount(count);
		await expect.poll(async () => (await stored(page, ctx)).pages?.length).toBe(count);
		await expect(page.getByRole('button', { name, exact: true })).toBeFocused();
	},
);

Then('"Delete page" is disabled', async ({ page }) => {
	await expect(
		rightPanel(page).getByRole('button', { name: m.deletePageNumber({ number: 1 }), exact: true }),
	).toBeDisabled();
});
