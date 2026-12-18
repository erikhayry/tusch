// Pages in the storyboard and page mode (REQ-496, REQ-593, REQ-594, REQ-595, REQ-374-1).
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import {
	chooseLayout,
	layoutPicker,
	movePanel,
	openPageMode,
	Pages,
	panelIds,
	setPageLayout,
	was,
} from '../../pageLayouts';
import { formatNamed, openComic, stored } from '../../panelImages';
import { storeComics } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

// Moving

Given('I moved panel {int} to {string}', async ({ page, ctx }, number: number, place: string) => {
	await movePanel(page, ctx, number, place);
});

When('I move panel {int} to {string}', async ({ page, ctx }, number: number, place: string) => {
	await movePanel(page, ctx, number, place);
});

When(
	/^I move the panel in page (\d+)'s tray to "([^"]*)"$/,
	async ({ page, ctx }, pageNumber: string, place: string) => {
		const pages = new Pages(page);
		const thumb = pages.thumbs(pages.tray(Number(pageNumber)));
		await expect(thumb).toHaveCount(1);
		const name = (await thumb.getAttribute('aria-label')) ?? (await thumb.innerText());
		const number = Number(/\d+/.exec(name)?.[0]);
		await movePanel(page, ctx, number, place);
	},
);

When('I reload the comic page', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
});

When('I delete page {int} and confirm', async ({ page }, number: number) => {
	await activate(
		page,
		page.getByRole('button', { name: m.deletePageNumber({ number }), exact: true }),
	);
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toBeVisible();
	await activate(page, dialog.getByRole('button', { name: m.deletePage(), exact: true }));
	await expect(dialog).toHaveCount(0);
});

Then('I can move a panel to {string}', async ({ page, ctx }, place: string) => {
	await movePanel(page, ctx, 1, place);
	const [, number] = /^Page (\d+)/.exec(place)!;
	await expect(new Pages(page).thumbs(new Pages(page).grid(Number(number)))).toHaveCount(1);
});

// What the pages hold

Then("every page's layout is {string}", async ({ page }, layout: string) => {
	const pages = new Pages(page);
	await expect(pages.all.first()).toBeVisible();
	for (const each of await pages.all.all()) {
		await expect(each.getByText(m.pageLayout({ layout }), { exact: true })).toBeVisible();
	}
});

Then('every page holds one panel', async ({ page, ctx }) => {
	const pages = new Pages(page);
	const count = (await panelIds(page, ctx)).length;
	await expect(pages.all).toHaveCount(count);
	for (let number = 1; number <= count; number++) {
		await expect(pages.thumbs(pages.grid(number))).toHaveCount(1);
	}
});

Then(
	/^page (\d+) holds the panel that was (\d+) and page (\d+) the panel that was (\d+)$/,
	async ({ page, ctx }, first: string, a: string, second: string, b: string) => {
		const pages = new Pages(page);
		for (const [at, panel] of [
			[first, a],
			[second, b],
		] as const) {
			await expect(
				pages.grid(Number(at)).locator(`a[href$="/panel/${was(ctx, Number(panel))}"]`),
			).toHaveCount(1);
			await expect(pages.thumbs(pages.grid(Number(at)))).toHaveCount(1);
		}
	},
);

Then(
	/^page (\d+) holds panel 1, with (?:the panel that was|panel) (\d+) in its "Not in comic" tray$/,
	async ({ page, ctx }, at: string, panel: string) => {
		const pages = new Pages(page);
		await expect(pages.grid(Number(at)).locator(`a[href$="/panel/${was(ctx, 1)}"]`)).toHaveCount(1);
		const tray = pages.tray(Number(at));
		await expect(tray.getByText(m.notInComic(), { exact: true })).toBeVisible();
		await expect(tray.locator(`a[href$="/panel/${was(ctx, Number(panel))}"]`)).toHaveCount(1);
	},
);

Then('page {int} has no panels', async ({ page }, number: number) => {
	const pages = new Pages(page);
	await expect(pages.pageOf(number)).toBeVisible();
	await expect(pages.thumbs(pages.pageOf(number))).toHaveCount(0);
});

Then(
	/^page (\d+) holds it again and page (\d+)'s tray is empty$/,
	async ({ page, ctx }, at: string, trayPage: string) => {
		const pages = new Pages(page);
		await expect(pages.grid(Number(at)).locator(`a[href$="/panel/${was(ctx, 3)}"]`)).toHaveCount(1);
		await expect(pages.thumbs(pages.tray(Number(trayPage)))).toHaveCount(0);
	},
);

Then(
	/^page (\d+)'s layout is "([^"]*)" and it has no panels$/,
	async ({ page }, number: string, layout: string) => {
		const pages = new Pages(page);
		await expect(
			pages.pageOf(Number(number)).getByText(m.pageLayout({ layout }), { exact: true }),
		).toBeVisible();
		await expect(pages.thumbs(pages.pageOf(Number(number)))).toHaveCount(0);
		await expect(
			pages.grid(Number(number)).getByText(m.emptySlot(), { exact: true }),
		).toBeVisible();
	},
);

Then('the comic has {int} pages', async ({ page, ctx }, count: number) => {
	await expect(new Pages(page).all).toHaveCount(count);
	await expect.poll(async () => (await stored(page, ctx)).pages?.length).toBe(count);
});

Then(
	/^"Delete page" is disabled for pages (\d+) and (\d+), which hold panels$/,
	async ({ page }, first: string, second: string) => {
		for (const number of [first, second].map(Number)) {
			await expect(
				page.getByRole('button', { name: m.deletePageNumber({ number }), exact: true }),
			).toBeDisabled();
		}
	},
);

Then(
	/^page (\d+) holds only the new panel and its layout is "([^"]*)"$/,
	async ({ page, ctx }, number: string, layout: string) => {
		const pages = new Pages(page);
		const ids = await panelIds(page, ctx);
		const added = ids.find((id) => !(ctx.before as string[]).includes(id));
		expect(added).toBeDefined();
		await expect(pages.thumbs(pages.grid(Number(number)))).toHaveCount(1);
		await expect(pages.grid(Number(number)).locator(`a[href$="/panel/${added}"]`)).toHaveCount(1);
		await expect(
			pages.pageOf(Number(number)).getByText(m.pageLayout({ layout }), { exact: true }),
		).toBeVisible();
	},
);

Then(
	/^page (\d+) holds the panel that was (\d+)$/,
	async ({ page, ctx }, number: string, panel: string) => {
		const pages = new Pages(page);
		await expect(pages.thumbs(pages.grid(Number(number)))).toHaveCount(1);
		await expect(
			pages.grid(Number(number)).locator(`a[href$="/panel/${was(ctx, Number(panel))}"]`),
		).toHaveCount(1);
	},
);

// REQ-593-11: pages as v1 stored them before they held their own panels.

Given(
	/^I have a comic saved before pages held their own panels, with page 1's layout "2 stacked"$/,
	async ({ page, ctx }) => {
		const [comic] = JSON.parse(
			readFileSync(
				path.resolve(import.meta.dirname, '../../../fixtures/comics-db-v2-examples.json'),
				'utf8',
			),
		).comics as Comic[];
		const panels = comic!.panels.slice(0, 3);
		// Before pages held their own panels, a page named only its layout and the panels filled
		// the pages in order.
		await storeComics(page, [{ ...comic!, panels, pages: [{ layout: 'two-stacked' }] }], 1);
		ctx.comicUrl = `/comic/${comic!.id}`;
		ctx.panelsAsMade = panels.map(({ id }) => id);
	},
);

Then(/^page 1 holds panels 1 and 2 and page 2 holds panel 3$/, async ({ page, ctx }) => {
	const pages = new Pages(page);
	await expect(pages.thumbs(pages.grid(1))).toHaveCount(2);
	await expect(pages.grid(1).locator(`a[href$="/panel/${was(ctx, 1)}"]`)).toHaveCount(1);
	await expect(pages.grid(1).locator(`a[href$="/panel/${was(ctx, 2)}"]`)).toHaveCount(1);
	await expect(
		pages.pageOf(1).getByText(m.pageLayout({ layout: m.layoutTwoStacked() }), { exact: true }),
	).toBeVisible();
	await expect(pages.thumbs(pages.grid(2))).toHaveCount(1);
	await expect(pages.grid(2).locator(`a[href$="/panel/${was(ctx, 3)}"]`)).toHaveCount(1);
});

// REQ-594-1

Then(
	"the storyboard shows pages 1, 2 and 3, each a grid of one slot holding its panel's thumbnail",
	async ({ page, ctx }) => {
		const pages = new Pages(page);
		const ids = await panelIds(page, ctx);
		await expect(pages.all).toHaveCount(3);
		for (const [index, id] of ids.entries()) {
			const grid = pages.grid(index + 1);
			await expect(pages.thumbs(grid)).toHaveCount(1);
			await expect(grid.getByText(m.emptySlot(), { exact: true })).toHaveCount(0);
			await expect(grid.locator(`a[href$="/panel/${id}"]`)).toHaveCount(1);
		}
	},
);

Then('selecting a thumbnail shows that panel on the stage', async ({ page, ctx }) => {
	const pages = new Pages(page);
	const [, second] = await panelIds(page, ctx);
	await activate(page, pages.thumbOf(second!));
	await expect(page).toHaveURL(new RegExp(`/panel/${second}$`));
	await expect(pages.thumbOf(second!)).toHaveAttribute('aria-current', 'page');
});

// REQ-374-1

Then(
	'the storyboard says "No panels yet." with an "Add panel" button, and no pages',
	async ({ page }) => {
		const { storyboard } = new WorkspacePage(page);
		await expect(storyboard.getByText(m.noPanelsYet(), { exact: true })).toBeVisible();
		await expect(storyboard.getByRole('button', { name: m.addPanel(), exact: true })).toBeVisible();
		await expect(new Pages(page).all).toHaveCount(0);
	},
);

Then(
	'the new panel shows on page 1 in the storyboard, and "No panels yet." and its button are gone, also after a reload',
	async ({ page, ctx }) => {
		for (const reload of [false, true]) {
			if (reload) {
				await gotoHydrated(page, page.url());
			}
			const pages = new Pages(page);
			const { storyboard } = pages.workspace;
			await expect(pages.thumbs(pages.grid(1))).toHaveCount(1);
			await expect(storyboard.getByText(m.noPanelsYet(), { exact: true })).toHaveCount(0);
			await expect(storyboard.getByRole('button', { name: m.addPanel(), exact: true })).toHaveCount(
				0,
			);
		}
		expect(await panelIds(page, ctx)).toHaveLength(1);
	},
);

// Page mode (REQ-496-2 … REQ-496-4, REQ-593-1, REQ-593-2, REQ-593-9, REQ-594-2 … REQ-594-4,
// REQ-595)

Given(
	/^I set page (\d+)'s layout to "([^"]+)" and (?:save|saved) the pages$/,
	async ({ page, ctx }, number: string, layout: string) => {
		await setPageLayout(page, ctx, Number(number), layout);
	},
);

Given('I saved {string} as its image format', async ({ page, ctx }, name: string) => {
	await (await openComic(page, ctx)).setImageFormat(formatNamed(name));
});

When('I open page {int} in page edit mode', async ({ page, ctx }, number: number) => {
	await openPageMode(page, ctx, number);
});

When(
	/^I open page (\d+) in page edit mode and choose "([^"]+)" as its layout without saving$/,
	async ({ page, ctx }, number: string, layout: string) => {
		await openPageMode(page, ctx, Number(number));
		await chooseLayout(page, layout);
	},
);

/** The panel ids in page `number`'s slots, in order, with null for an empty slot. */
async function slotsOf(page: Page, number: number) {
	const cells = new Pages(page).grid(number).locator(':scope > li');
	await expect(cells.first()).toBeVisible();
	return cells.evaluateAll((items) =>
		items.map(
			(item) => /\/panel\/([^/?#]+)$/.exec(item.querySelector('a')?.href ?? '')?.[1] ?? null,
		),
	);
}

Then(
	'page {int} holds panel {int} and an empty slot',
	async ({ page, ctx }, number: number, panel: number) => {
		await expect.poll(() => slotsOf(page, number)).toEqual([was(ctx, panel), null]);
	},
);

Then('page {int} holds panel {int}', async ({ page, ctx }, number: number, panel: number) => {
	await expect.poll(() => slotsOf(page, number)).toEqual([was(ctx, panel)]);
});

Then(
	'page {int} holds the panels that were {int} and {int}',
	async ({ page, ctx }, number: number, first: number, second: number) => {
		await expect.poll(() => slotsOf(page, number)).toEqual([was(ctx, first), was(ctx, second)]);
	},
);

Then(
	"page {int}'s first slot is empty and its second still holds the panel that was {int}",
	async ({ page, ctx }, number: number, panel: number) => {
		await expect.poll(() => slotsOf(page, number)).toEqual([null, was(ctx, panel)]);
		await expect(
			new Pages(page).grid(number).getByText(m.emptySlot(), { exact: true }),
		).toBeVisible();
	},
);

Then(
	'page {int} holds panel {int} and the new panel',
	async ({ page, ctx }, number: number, panel: number) => {
		const added = (await panelIds(page, ctx)).find((id) => !ctx.panelsAsMade!.includes(id));
		expect(added, 'a panel was added').toBeDefined();
		await expect.poll(() => slotsOf(page, number)).toEqual([was(ctx, panel), added]);
	},
);

Then(/^page (\d+)'s layout is "([^"]*)"$/, async ({ page }, number: string, layout: string) => {
	await expect(
		new Pages(page).pageOf(Number(number)).getByText(m.pageLayout({ layout }), { exact: true }),
	).toBeVisible();
});

// REQ-594-2: the cells' boxes, as the storyboard draws them.
Then(
	/^page (\d+)'s grid shows panel (\d+)'s thumbnail (and "Empty" side by side|above "Empty")$/,
	async ({ page, ctx }, number: string, panel: string, how: string) => {
		const cells = new Pages(page).grid(Number(number)).locator(':scope > li');
		await expect(cells).toHaveCount(2);
		await expect(cells.nth(0).locator(`a[href$="/panel/${was(ctx, Number(panel))}"]`)).toHaveCount(
			1,
		);
		await expect(cells.nth(1).getByText(m.emptySlot(), { exact: true })).toBeVisible();
		const [first, second] = [await cells.nth(0).boundingBox(), await cells.nth(1).boundingBox()];
		if (how.includes('side by side')) {
			expect(Math.abs(second!.y - first!.y)).toBeLessThanOrEqual(2);
			expect(second!.x).toBeGreaterThanOrEqual(first!.x + first!.width - 1);
		} else {
			expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height - 1);
			expect(Math.abs(second!.x - first!.x)).toBeLessThanOrEqual(2);
		}
	},
);

// REQ-594-3

Then(
	"the canvas shows the new layout, and the Save bar says the layout isn't saved",
	async ({ page, ctx }) => {
		const canvas = page.getByRole('group', { name: m.pagePanels({ number: 1 }), exact: true });
		await expect(canvas.getByText(m.emptySlot(), { exact: true })).toBeVisible();
		await expect(page.getByRole('status').filter({ hasText: m.layoutUnsaved() })).toBeVisible();
		expect((await stored(page, ctx)).pages?.[0]?.layout ?? 'one').toBe('one');
	},
);

Then(
	"page {int}'s grid in the storyboard still shows one slot",
	async ({ page, ctx }, number: number) => {
		// The storyboard in another tab of the same browser, which reads the same storage.
		const other = await page.context().newPage();
		await gotoHydrated(other, ctx.comicUrl!);
		await expect(new Pages(other).grid(number).locator(':scope > li')).toHaveCount(1);
		await other.close();
	},
);

Then(
	/^page (\d+)'s layout is still "([^"]*)"$/,
	async ({ page, ctx }, number: string, layout: string) => {
		await expect(
			layoutPicker(page).getByRole('button', { name: layout, exact: true }),
		).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByRole('status').filter({ hasText: m.layoutUnsaved() })).toHaveCount(0);
		expect((await stored(page, ctx)).pages?.[Number(number) - 1]?.layout ?? 'one').toBe('one');
	},
);

// REQ-594-4

Then(
	/^page (\d+)'s thumbnails are panels (\d+) and (\d+), in slot order, each with a "Move to…" menu that lists every page, slot and tray$/,
	async ({ page, ctx }, number: string, first: string, second: string) => {
		const at = Number(number);
		await expect
			.poll(() => slotsOf(page, at))
			.toEqual([was(ctx, Number(first)), was(ctx, Number(second))]);
		const pages = (await stored(page, ctx)).pages ?? [];
		const places = pages.reduce((sum, { slots }) => sum + slots.length + 1, 0);
		const cells = new Pages(page).grid(at).locator(':scope > li');
		for (let index = 0; index < 2; index++) {
			const trigger = cells.nth(index).getByRole('button', {
				name: new RegExp(`^${m.movePanelTo({ number: 0 }).replace('0', '\\d+')}$`),
			});
			await activate(page, trigger);
			// Every place but the panel's own.
			await expect(page.getByRole('menuitem')).toHaveCount(places - 1);
			await page.keyboard.press('Escape');
			await expect(page.getByRole('menuitem')).toHaveCount(0);
		}
	},
);

// REQ-595

Then(/^its layout picker offers (.+), in that order$/, async ({ page }, list: string) => {
	const names = [...list.matchAll(/"([^"]+)"/g)].map(([, name]) => name!);
	await expect(layoutPicker(page).getByRole('button')).toHaveText(names);
});

/** A page's note that its layout doesn't fit, with the icon drawn beside it. */
const misfitIn = (page: Page, number: number) =>
	new Pages(page)
		.pageOf(number)
		.locator('p')
		.filter({ hasText: new RegExp(`${m.layoutMisfitPortrait()}|${m.layoutMisfitLandscape()}`) });

Then(
	/^page (\d+)'s layout is still "([^"]*)", with a warning icon and "([^"]*)"$/,
	async ({ page }, number: string, layout: string, note: string) => {
		const pages = new Pages(page);
		await expect(
			pages.pageOf(Number(number)).getByText(m.pageLayout({ layout }), { exact: true }),
		).toBeVisible();
		const shown = misfitIn(page, Number(number));
		await expect(shown).toHaveText(new RegExp(`${note}$`));
		await expect(shown.locator('[aria-hidden="true"]')).toHaveText('⚠');
	},
);

Then('page {int} has no warning', async ({ page }, number: number) => {
	await expect(new Pages(page).pageOf(number)).toBeVisible();
	await expect(misfitIn(page, number)).toHaveCount(0);
});

Then(
	/^page (\d+) has no note and its layout no longer offers "([^"]*)"$/,
	async ({ page, ctx }, number: string, layout: string) => {
		await expect(new Pages(page).pageOf(Number(number))).toBeVisible();
		await expect(misfitIn(page, Number(number))).toHaveCount(0);
		await openPageMode(page, ctx, Number(number));
		await expect(layoutPicker(page).getByRole('button').first()).toBeVisible();
		await expect(layoutPicker(page).getByRole('button', { name: layout, exact: true })).toHaveCount(
			0,
		);
	},
);
