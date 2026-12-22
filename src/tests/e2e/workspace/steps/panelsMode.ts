// A Panels comic shows no pages (#896): the canvas, the left tab, moving in the order, Add panel
// and a page's address.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { layoutPicker, panelIds, was } from '../../pageLayouts';
import { comicOf, stored } from '../../panelImages';
import { canvas, canvasPage, canvasPanel } from '../canvas';
import { leftPanel } from '../tabs';
import { WorkspacePage } from '../pages/workspacePage';

const numbersIn = (list: string) => list.split(',').map((number) => Number(number.trim()));

/** The panels in the comic, in reading order, as stored. */
const inComic = async (page: Page, ctx: Ctx) => {
	const comic = await stored(page, ctx);
	const slotted = new Set((comic.pages ?? []).flatMap(({ slots }) => slots));
	return comic.panels.map(({ id }) => id).filter((id) => slotted.has(id));
};

const canvasLink = (page: Page, panelId: string) =>
	canvas(page).locator(`a[href$="/panel/${panelId}"]`);

// REQ-896-1

Then(
	'the canvas shows the cover, then panels 1, 2 and 3, each with its number',
	async ({ page }) => {
		const links = canvas(page).getByRole('link');
		const names = [m.cover(), ...[1, 2, 3].map((number) => m.panelNumber({ number }))];
		await expect(links).toHaveCount(names.length);
		for (const [index, name] of names.entries()) {
			await expect(links.nth(index)).toHaveAccessibleName(name);
		}
		// Each panel's number shows above it, not only to a screen reader.
		await expect(canvas(page).locator('[data-page] > span[aria-hidden="true"]')).toHaveText(
			[1, 2, 3].map((number) => m.panelNumber({ number })),
		);
	},
);

Then('the canvas shows no page, page label or layout', async ({ page }) => {
	await expect(canvasPanel(page, 3)).toBeVisible();
	await expect(canvasPage(page, 1)).toHaveCount(0);
	await expect(canvas(page).locator('a[href*="/page/"]')).toHaveCount(0);
	await expect(canvas(page).locator('[data-layout]')).toHaveCount(0);
});

// REQ-896-2

Then('the left panel\'s tabs are "Panels" and "Cast"', async ({ page }) => {
	await expect(leftPanel(page).getByRole('tab')).toHaveText([m.panelsTab(), m.inspectorCast()]);
});

Then(
	'"Panels" lists the cover and panels 1, 2 and 3, with no page, layout, "Delete page" or "Add page"',
	async ({ page }) => {
		const list = new WorkspacePage(page).storyboard;
		const names = [m.coverAndSettings(), 1, 2, 3].map((name) =>
			typeof name === 'string' ? name : m.panelNumber({ number: name }),
		);
		const links = list.getByRole('link');
		await expect(links).toHaveCount(names.length);
		for (const [index, name] of names.entries()) {
			await expect(links.nth(index)).toHaveAccessibleName(new RegExp(`^${name}\\b`));
		}
		await expect(list.locator('a[href*="/page/"]')).toHaveCount(0);
		// No page row, so nothing folds (#892).
		await expect(list.locator('[aria-expanded]')).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.deletePage(), exact: true })).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.addPage(), exact: true })).toHaveCount(0);
	},
);

// REQ-896-3, REQ-896-4, REQ-896-5

Then(
	/^the panels read in the order that was ([\d, ]+), with focus on the one that was (\d+)$/,
	async ({ page, ctx }, order: string, moved: string) => {
		const expected = numbersIn(order).map((number) => was(ctx, number));
		await expect.poll(() => inComic(page, ctx)).toEqual(expected);
		await expect(canvasLink(page, was(ctx, Number(moved)))).toBeFocused();
	},
);

Then('the right panel shows no layout', async ({ page }) => {
	await expect(page.getByRole('button', { name: m.takeOutOfComic(), exact: true })).toBeVisible();
	await expect(layoutPicker(page)).toHaveCount(0);
});

Then(
	/^"Not in comic" holds it, and the panels read in the order that was ([\d, ]+)$/,
	async ({ page, ctx }, order: string) => {
		await expect
			.poll(() => inComic(page, ctx))
			.toEqual(numbersIn(order).map((number) => was(ctx, number)));
		await expect(
			canvas(page)
				.getByRole('group', { name: m.notInComic(), exact: true })
				.locator(`a[href$="/panel/${was(ctx, 2)}"]`),
		).toBeVisible();
	},
);

// REQ-896-6

Then(
	'the new panel is panel 2, on a page of its own in the stored comic',
	async ({ page, ctx }) => {
		const before = ctx.before as string[];
		const ids = await panelIds(page, ctx);
		const added = ids.find((id) => !before.includes(id));
		expect(ids.indexOf(added!)).toBe(1);
		// A comic with no stored pages has each panel on a page of its own.
		const pages = (await stored(page, ctx)).pages;
		if (pages) {
			expect(pages.find(({ slots }) => slots.includes(added!))?.slots).toEqual([added]);
		}
		await expect(canvasPanel(page, 2)).toHaveAttribute('href', new RegExp(`/panel/${added}$`));
	},
);

// REQ-896-7

When('I open the address of page {int}', async ({ page, ctx }, number: number) => {
	await gotoHydrated(page, `${comicOf(ctx)}/page/${number}`);
});

Then('panel {int} is selected on the canvas', async ({ page }, number: number) => {
	await expect(canvasPanel(page, number)).toHaveAttribute('aria-current', 'true');
});
