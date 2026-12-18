// Pages in the storyboard (REQ-496-1, REQ-593, REQ-594-1, REQ-374-1).
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { openComic, stored } from '../../panelImages';
import { storeComics } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

/** The storyboard's pages, each found by its heading. */
class Pages {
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
const panelIds = async (page: Page, ctx: Ctx) =>
	(await stored(page, ctx)).panels.map(({ id }) => id);

/** "The panel that was n": the ids as they were before the first move, kept in `ctx.before`. */
const was = (ctx: Ctx, number: number) => {
	const id = (ctx.before as string[] | undefined)?.[number - 1];
	expect(id, `panel ${number} was recorded`).toBeDefined();
	return id!;
};

/** "Page 1, slot 2" or "Page 1, not in comic", as the Move menu's item. */
const placeItem = (place: string) => {
	const match = /^Page (\d+), (?:slot (\d+)|not in comic)$/.exec(place);
	expect(match, `a place: ${place}`).not.toBeNull();
	const [, page, slot] = match!;
	return slot === undefined
		? m.placeTray({ page: Number(page) })
		: m.placeSlot({ page: Number(page), slot: Number(slot) });
};

/** Picks `place` in panel `number`'s Move menu by keyboard, and waits for the write. */
async function movePanel(page: Page, ctx: Ctx, number: number, place: string) {
	await openComic(page, ctx);
	ctx.before ??= await panelIds(page, ctx);
	const before = JSON.stringify((await stored(page, ctx)).pages ?? null);
	await activate(page, page.getByRole('button', { name: m.movePanelTo({ number }), exact: true }));
	const item = page.getByRole('menuitem', { name: placeItem(place), exact: true });
	await expect(item).toBeVisible();
	for (let step = 0; step < 40 && (await item.getAttribute('data-highlighted')) === null; step++) {
		await page.keyboard.press('ArrowDown');
	}
	await page.keyboard.press('Enter');
	await expect
		.poll(async () => JSON.stringify((await stored(page, ctx)).pages ?? null))
		.not.toBe(before);
}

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
	/^page (\d+) holds panel 1, with the panel that was (\d+) in its "Not in comic" tray$/,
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
		ctx.before = panels.map(({ id }) => id);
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
