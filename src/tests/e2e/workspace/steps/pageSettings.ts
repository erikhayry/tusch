// A page's own settings (#890): its settings button on the canvas, the panels on it with their
// places, how full it is, "Add panel to this page" and why "Delete page" is disabled.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { deletePageButton, panelIds, selectPage, was } from '../../pageLayouts';
import { stored } from '../../panelImages';
import { canvasPanel } from '../canvas';

const rightPanel = (page: Page) => page.getByRole('region', { name: m.inspector(), exact: true });

/** The panels a page's settings list, named by their heading. */
const panelsOnPage = (page: Page) =>
	rightPanel(page).getByRole('list', { name: m.panelsOnPage(), exact: true });

const addToPage = (page: Page) =>
	rightPanel(page).getByRole('button', { name: m.addPanelToPage(), exact: true });

When('I press "Settings for page {int}" on the canvas', async ({ page, ctx }, number: number) => {
	await selectPage(page, ctx, number);
});

// REQ-890-1

Then(
	'page {int} is selected at its own address, and the right panel shows "Page {int}"',
	async ({ page, ctx }, number: number, named: number) => {
		await expect(page).toHaveURL(new URL(`${ctx.comicUrl!}/page/${number}`, page.url()).href);
		await expect(
			rightPanel(page).getByRole('heading', { name: m.pageNumber({ number: named }), exact: true }),
		).toBeVisible();
	},
);

// REQ-890-2

Then(
	'"Panels on this page" lists panel {int} at "place {int}"',
	async ({ page }, panel: number, place: number) => {
		const rows = panelsOnPage(page).getByRole('listitem');
		await expect(rows).toHaveCount(1);
		await expect(
			rows.getByRole('link', { name: m.panelNumber({ number: panel }), exact: true }),
		).toBeVisible();
		await expect(rows).toContainText(m.placeOnPage({ number: place }));
	},
);

When('I choose panel {int} there', async ({ page }, panel: number) => {
	await activate(
		page,
		panelsOnPage(page).getByRole('link', { name: m.panelNumber({ number: panel }), exact: true }),
	);
});

Then("panel {int}'s settings open", async ({ page, ctx }, panel: number) => {
	await expect(page).toHaveURL(new RegExp(`/panel/${was(ctx, panel)}$`));
	await expect(canvasPanel(page, panel)).toHaveAttribute('aria-current', 'true');
	await expect(
		rightPanel(page).getByRole('button', { name: m.takeOutOfComic(), exact: true }),
	).toBeVisible();
});

// REQ-890-3, REQ-890-4

Then('its settings say {string}', async ({ page }, words: string) => {
	await expect(rightPanel(page).getByText(words, { exact: true })).toBeVisible();
});

When('I press "Add panel to this page" and add the panel', async ({ page, ctx }) => {
	ctx.before = await panelIds(page, ctx);
	await activate(page, addToPage(page));
	const instruction = page.getByLabel(m.addPanelInstruction(), { exact: true });
	await expect(instruction).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(
		page.getByRole('dialog').getByRole('button', { name: m.addPanel(), exact: true }),
	).toBeFocused();
	await page.keyboard.press('Enter');
	await expect
		.poll(async () => (await panelIds(page, ctx)).length)
		.toBe((ctx.before as string[]).length + 1);
});

Then(
	'the new panel fills slot {int} of page {int}',
	async ({ page, ctx }, slot: number, number: number) => {
		const before = ctx.before as string[];
		const added = (await panelIds(page, ctx)).find((id) => !before.includes(id));
		expect(added, 'a panel was added').toBeDefined();
		await expect
			.poll(async () => (await stored(page, ctx)).pages?.[number - 1]?.slots[slot - 1])
			.toBe(added);
	},
);

Then('there is no "Add panel to this page"', async ({ page }) => {
	await expect(addToPage(page)).toHaveCount(0);
});

// REQ-890-5

Then('"Delete page" is disabled, with {string}', async ({ page }, reason: string) => {
	const button = deletePageButton(page, 1);
	await expect(button).toBeDisabled();
	await expect(button).toHaveAccessibleDescription(reason);
	await expect(rightPanel(page).getByText(reason, { exact: true })).toBeVisible();
});
