import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../tests/e2e/bdd';
import {
	ARTICLE_URL,
	createComic,
	deletePanel,
	storedComic,
} from '../../../../../../tests/e2e/createdComic';
import { confirmDeletion } from '../../../../../../tests/e2e/confirm';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { formatNamed, setImageFormat } from '../../../../../../tests/e2e/imageFormat';
import { activate, chooseOption } from '../../../../../../tests/e2e/keyboard';
import {
	cardPanelLink,
	cellBox,
	escapeRegExp,
	expectHolds,
	expectNoPanels,
	expectSide,
	expectSlots,
	layoutLabel,
	movePanel,
	pageCells,
	pageCount,
	pageGroup,
	pageLayoutSelect,
	panelRows,
	rowOfPanel,
	saveAsBeforePagesOwnedPanels,
	selectedLayout,
	setPageLayout,
	sidePanelNumber,
} from '../../../../../../tests/e2e/pages';
import { owningCard } from '../utils/overview';

/** "1, 2 and 3" or "1 and 2": the panel numbers a scenario reads. */
const numbersIn = (text: string) => text.match(/\d+/g)?.map(Number) ?? [];

/** The panel a scenario calls "panel 3" or "the panel that was 3": its number when the comic was made. */
function originally(ctx: Ctx, number: number) {
	return comicFrom(ctx).panels[number - 1];
}

/** The panel the new-panel steps added: the one the comic was made without. */
async function addedPanel(page: Parameters<typeof storedComic>[0], ctx: Ctx) {
	const comic = comicFrom(ctx);
	const added = (await storedComic(page, comic.id)).panels.filter(
		({ id }) => !comic.panels.some((made) => made.id === id),
	);
	expect(added, 'one panel was added').toHaveLength(1);
	return added[0];
}

When('I go back to the comic page', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
});

const MOVE = /^I (?:move|moved) panel (\d+) to "([^"]+)"$/;
const MOVE_SIDE = /^I (?:move|moved) the panel on page (\d+)'s side to "([^"]+)"$/;
const PUT = /^I put panels ([\d, and]+) on page (\d+) as "([^"]+)"$/;

/** Move panel `number` and remember it, for the steps that say "that panel" or "it". */
async function move(page: Parameters<typeof movePanel>[0], ctx: Ctx, number: number, to: string) {
	const comic = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${comic.id}`);
	ctx.panelId = (await storedComic(page, comic.id)).panels[number - 1].id;
	await movePanel(page, comic.id, number, to);
}

// One step for "I move …" and "I moved …": a step matches whatever keyword the scenario starts with.
Given(MOVE, async ({ page, ctx }, number: string, to: string) => {
	await move(page, ctx, Number(number), to);
});

Given(MOVE_SIDE, async ({ page, ctx }, side: string, to: string) => {
	const comic = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${comic.id}`);
	await move(page, ctx, await sidePanelNumber(page, Number(side)), to);
});

// "I put panels 1, 2 and 3 on page 1 as …": the layout, then each later panel moved into its slot
// (panel numbers follow the pages, so the panels keep their numbers while they are moved in).
Given(PUT, async ({ page, ctx }, list: string, target: string, layout: string) => {
	await setPageLayout(page, comicFrom(ctx).id, Number(target), layout);
	for (const number of numbersIn(list).slice(1)) {
		await move(page, ctx, number, `Page ${target}, slot ${number}`);
	}
});

Given(
	/^I have a comic saved before pages held their own panels, with page 1's layout "([^"]+)"$/,
	async ({ page, ctx }, layout: string) => {
		ctx.comic = await storedComic(
			page,
			await createComic(page, ARTICLE_URL, { imageFormat: 'both' }),
		);
		await saveAsBeforePagesOwnedPanels(page, ctx.comic.id, layout);
	},
);

When('I delete page {int} and confirm', async ({ page }, number: number) => {
	await activate(
		page,
		page.getByRole('button', { name: m.deletePage({ page: number }), exact: true }),
	);
	await confirmDeletion(page);
});

When('I can move a panel to {string}', async ({ page, ctx }, to: string) => {
	// The first panel into page 4's only slot: it is there, the empty page's slot is not a dead end.
	await move(page, ctx, 1, to);
});

Given(
	/^I set page (\d+)'s layout to "([^"]+)" and saved the pages$/,
	async ({ page, ctx }, number: string, layout: string) => {
		await setPageLayout(page, comicFrom(ctx).id, Number(number), layout);
	},
);

When(
	/^I set page (\d+)'s layout to "([^"]+)" and save the pages$/,
	async ({ page, ctx }, number: string, layout: string) => {
		await setPageLayout(page, comicFrom(ctx).id, Number(number), layout);
	},
);

When('I reload the comic page', async ({ page }) => {
	await gotoHydrated(page, page.url());
});

When('I delete panel {int}', async ({ page, ctx }, number: number) => {
	await deletePanel(page, comicFrom(ctx).id, number);
});

Then("every page's layout is {string}", async ({ page, ctx }, layout: string) => {
	const { panels } = comicFrom(ctx);
	expect(panels.length).toBeGreaterThan(1);
	// One page per panel while every page holds one.
	await expect(page.getByRole('heading', { name: m.pages(), level: 2, exact: true })).toBeVisible();
	await expect(pageLayoutSelect(page, 1)).toBeVisible();
	await expect(pageLayoutSelect(page, panels.length + 1)).toHaveCount(0);
	for (let number = 1; number <= panels.length; number++) {
		await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
	}
});

Then('every page holds one panel', async ({ page, ctx }) => {
	for (const [index, panel] of comicFrom(ctx).panels.entries()) {
		await expectSlots(page, index + 1, [panel]);
	}
});

Then("page {int}'s layout is {string}", async ({ page }, number: number, layout: string) => {
	await expect(pageLayoutSelect(page, number)).toBeVisible();
	await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
});

const holdsBy = (ctx: Ctx, numbers: number[]) => numbers.map((number) => originally(ctx, number));

Then(
	'page {int} holds panel {int} and an empty slot',
	async ({ page, ctx }, number: number, panel: number) => {
		await expectSlots(page, number, [originally(ctx, panel), null]);
	},
);

Then('page {int} holds panel {int}', async ({ page, ctx }, number: number, panel: number) => {
	await expectHolds(page, number, [originally(ctx, panel)]);
});

Then(
	'page {int} holds panel {int}, with panel {int} on the side',
	async ({ page, ctx }, number: number, panel: number, side: number) => {
		await expectSlots(page, number, [originally(ctx, panel)]);
		await expectSide(page, number, [originally(ctx, side)]);
	},
);

Then(
	'page {int} holds panel {int}, with the panel that was {int} on the side',
	async ({ page, ctx }, number: number, panel: number, side: number) => {
		await expectSlots(page, number, [originally(ctx, panel)]);
		await expectSide(page, number, [originally(ctx, side)]);
	},
);

Then(
	'page {int} holds the panels that were {int} and {int}',
	async ({ page, ctx }, number: number, first: number, second: number) => {
		await expectSlots(page, number, holdsBy(ctx, [first, second]));
	},
);

Then(
	'page {int} holds the panel that was {int}',
	async ({ page, ctx }, number: number, was: number) => {
		await expectHolds(page, number, [originally(ctx, was)]);
	},
);

Then('page {int} has no panels', async ({ page }, number: number) => {
	await expectNoPanels(page, number);
});

Then(
	/^page (\d+) holds the panel that was (\d+) and page (\d+) the panel that was (\d+)$/,
	async ({ page, ctx }, first: string, was: string, second: string, other: string) => {
		await expectHolds(page, Number(first), [originally(ctx, Number(was))]);
		await expectHolds(page, Number(second), [originally(ctx, Number(other))]);
	},
);

Then(
	"that panel's row under page {int} says {string}",
	async ({ page, ctx }, number: number, text: string) => {
		expect(text).toBe(m.notOnAPage());
		await expect(await rowOfPanel(page, number, ctx.panelId ?? '')).toContainText(text);
	},
);

Then(
	'page {int} holds it again and page {int} has nothing on the side',
	async ({ page, ctx }, number: number, other: number) => {
		await expectSlots(page, number, [{ id: ctx.panelId ?? '' }]);
		await expectSide(page, other, []);
	},
);

Then(
	'page {int} holds only the new panel and its layout is {string}',
	async ({ page, ctx }, number: number, layout: string) => {
		await expectHolds(page, number, [await addedPanel(page, ctx)]);
		await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
	},
);

Then(
	'page {int} holds panel {int} and the new panel',
	async ({ page, ctx }, number: number, panel: number) => {
		await expectSlots(page, number, [originally(ctx, panel), await addedPanel(page, ctx)]);
	},
);

Then(
	"page {int}'s layout is {string} and it has no panels",
	async ({ page }, number: number, layout: string) => {
		await expect(pageLayoutSelect(page, number)).toBeVisible();
		await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
		await expectNoPanels(page, number);
	},
);

Then('the comic has {int} pages', async ({ page }, count: number) => {
	await expect(pageCount(page)).toHaveCount(count);
});

Then(
	'pages {int} and {int}, which hold panels, have no {string} button',
	async ({ page }, first: number, second: number, name: string) => {
		expect(m.deletePage({ page: first })).toContain(name);
		for (const number of [first, second]) {
			await expect(pageGroup(page, number)).toBeVisible();
			await expect(
				page.getByRole('button', { name: m.deletePage({ page: number }), exact: true }),
			).toHaveCount(0);
		}
	},
);

Then(
	"page {int}'s first slot is empty and its second still holds the panel that was {int}",
	async ({ page, ctx }, number: number, was: number) => {
		await expectSlots(page, number, [null, originally(ctx, was)]);
	},
);

Then(
	/^page (\d+) holds panels (\d+) and (\d+) and page (\d+) holds panel (\d+)$/,
	async ({ page, ctx }, first: string, a: string, b: string, second: string, c: string) => {
		await expectSlots(page, Number(first), holdsBy(ctx, [Number(a), Number(b)]));
		await expectSlots(page, Number(second), holdsBy(ctx, [Number(c)]));
	},
);

// REQ-594

Then(
	"the {string} card shows pages {int}, {int} and {int}, each a grid of one cell holding its panel's thumbnail",
	async ({ page, ctx }, card: string, first: number, second: number, third: number) => {
		expect(card).toBe(m.pages());
		const { panels } = comicFrom(ctx);
		for (const [index, number] of [first, second, third].entries()) {
			const panel = panels[index];
			await expect(pageGroup(page, number)).toBeVisible();
			expect(await owningCard(pageGroup(page, number))).toBe(card);
			await expect(pageCells(page, number)).toHaveCount(1);
			const thumbnail = pageCells(page, number).getByRole('link', { name: panel.editorialTitle });
			await expect(thumbnail).toBeVisible();
			expect(await thumbnail.getAttribute('href')).toMatch(new RegExp(`/${panel.id}$`));
		}
	},
);

Then('each thumbnail links to its panel page', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	for (const [index, panel] of comic.panels.entries()) {
		const link = pageCells(page, index + 1).getByRole('link');
		await expect(link).toHaveAttribute('href', `/comic/${comic.id}/${panel.id}`);
	}
	await activate(page, cardPanelLink(page, comic.panels[0].id));
	await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}/${comic.panels[0].id}$`));
	await page.goBack();
});

/** Page `number`'s grid has `panel`'s thumbnail in its first cell and `empty` in its second. */
async function expectThumbnailAndEmpty(
	page: Page,
	ctx: Ctx,
	number: number,
	panel: number,
	empty: string,
) {
	expect(empty).toBe(m.emptySlot());
	await expectSlots(page, number, [originally(ctx, panel), null]);
	return { first: await cellBox(page, number, 0), second: await cellBox(page, number, 1) };
}

// A wide screen: the grids are laid out as the reader's wide-screen pages are (REQ-594-2).
Then(
	"page {int}'s grid shows panel {int}'s thumbnail and {string} side by side",
	async ({ page, ctx }, number: number, panel: number, empty: string) => {
		const { first, second } = await expectThumbnailAndEmpty(page, ctx, number, panel, empty);
		expect(second.x).toBeGreaterThanOrEqual(first.x + first.width - 1);
		expect(Math.abs(second.y - first.y)).toBeLessThan(first.height / 2);
	},
);

Then(
	"page {int}'s grid shows panel {int}'s thumbnail above {string}",
	async ({ page, ctx }, number: number, panel: number, empty: string) => {
		const { first, second } = await expectThumbnailAndEmpty(page, ctx, number, panel, empty);
		expect(second.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
		expect(Math.abs(second.x - first.x)).toBeLessThan(first.width / 2);
	},
);

When(
	"I choose {string} as page {int}'s layout without saving",
	async ({ page, ctx }, layout: string, number: number) => {
		await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
		await expect(pageLayoutSelect(page, number)).toBeVisible();
		await chooseOption(page, pageLayoutSelect(page, number), layoutLabel(layout));
		await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
	},
);

Then("page {int}'s grid still shows one cell", async ({ page }, number: number) => {
	await expect(pageCells(page, number)).toHaveCount(1);
});

Then(
	'under page {int} are rows for panels {int} and {int}, in slot order, each with its number, title, {string} and {string}',
	async (
		{ page, ctx },
		number: number,
		first: number,
		second: number,
		move: string,
		remove: string,
	) => {
		expect(move).toBe(m.movePanelTo({ number: 0 }).replace('0', 'n'));
		expect(remove.toLowerCase()).toBe(m.deletePanel({ number: 0 }).replace('0', 'n').toLowerCase());
		await expectHolds(page, number, holdsBy(ctx, [first, second]));
		const comic = await storedComic(page, comicFrom(ctx).id);
		const rows = panelRows(page, pageGroup(page, number));
		for (const [index, was] of [first, second].entries()) {
			const id = originally(ctx, was).id;
			const current = comic.panels.findIndex((panel) => panel.id === id) + 1;
			const row = rows.nth(index);
			await expect(row).toContainText(String(current));
			await expect(row).toContainText(comic.panels[current - 1].editorialTitle);
			await expect(
				row.getByRole('combobox', { name: m.movePanelTo({ number: current }), exact: true }),
			).toBeVisible();
			await expect(
				row.getByRole('button', { name: m.deletePanel({ number: current }), exact: true }),
			).toBeVisible();
		}
	},
);

Then(
	/^there is no "([^"]+)" card, and neither "([^"]+)" nor "([^"]+)"$/,
	async ({ page }, card: string, hint: string, narrowHint: string) => {
		// The hints' texts are written out: their messages are removed with the strip.
		expect([card, hint, narrowHint]).toEqual([
			m.panels(),
			'Select a panel to edit · scroll sideways for more',
			'Swipe for more',
		]);
		await expect(
			page.getByRole('heading', { name: m.pages(), level: 2, exact: true }),
		).toBeVisible();
		await expect(page.getByRole('heading', { name: card, exact: true })).toHaveCount(0);
		await expect(page.getByText(hint, { exact: true })).toHaveCount(0);
		await expect(page.getByText(narrowHint, { exact: true })).toHaveCount(0);
	},
);

const quoted = (list: string) => [...list.matchAll(/"([^"]+)"/g)].map((match) => match[1] ?? '');

/** The labels a page's layout select offers, in order. */
const offeredLayouts = (page: Page, number: number) =>
	pageLayoutSelect(page, number).evaluate((element) =>
		[...(element as HTMLSelectElement).options].map((option) => option.textContent?.trim() ?? ''),
	);

Then("each page's layout offers {}, in that order", async ({ page, ctx }, layouts: string) => {
	const expected = quoted(layouts).map(layoutLabel);
	const { panels } = comicFrom(ctx);
	for (let number = 1; number <= panels.length; number++) {
		await expect(pageLayoutSelect(page, number)).toBeVisible();
		expect(await offeredLayouts(page, number)).toEqual(expected);
	}
});

Given('I saved {string} as its image format', async ({ page, ctx }, label: string) => {
	await setImageFormat(page, comicFrom(ctx).id, formatNamed(label));
});

Then(
	"page {int}'s layout is still {string} and it says {string}",
	async ({ page }, number: number, layout: string, note: string) => {
		expect(note).toBe(m.pageLayoutDoesNotFit());
		await expect(pageLayoutSelect(page, number)).toBeVisible();
		await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
		await expect(pageLayoutSelect(page, number)).toHaveAccessibleDescription(
			new RegExp(escapeRegExp(note)),
		);
	},
);

Then('page {int} has no such note', async ({ page }, number: number) => {
	await expect(pageLayoutSelect(page, number)).toBeVisible();
	await expect(pageLayoutSelect(page, number)).not.toHaveAccessibleDescription(
		new RegExp(escapeRegExp(m.pageLayoutDoesNotFit())),
	);
});

Then(
	'page {int} has no note and its layout no longer offers {string}',
	async ({ page }, number: number, layout: string) => {
		await expect(pageLayoutSelect(page, number)).toBeVisible();
		await expect(page.getByText(m.pageLayoutDoesNotFit())).toHaveCount(0);
		expect(await offeredLayouts(page, number)).not.toContain(layoutLabel(layout));
	},
);
