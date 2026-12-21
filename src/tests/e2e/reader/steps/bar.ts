// The Reader's bar and end card: the ways back and out, and how the bar fades while reading
// (docs/v2/ux-proposal.md, "Reader"; REQ-87-1, REQ-87-3, REQ-299-1, REQ-299-2, REQ-474-1).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { activate, tabTo } from '../../keyboard';
import { comicOf, stored } from '../../panelImages';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { boxOf, ReaderPage } from '../pages/readerPage';

/** WCAG's smallest target the proposal allows a phone (REQ-299-1). */
const MIN_TARGET = 36;

const readerOf = (page: Page, ctx: Ctx) => new ReaderPage(page, comicOf(ctx));

/** The names the scenarios quote, as the Reader shows them in English. */
const ACTION_NAMES = ['Back to editing', 'Download', 'Library'];

/** Waits for the bar to settle after a scroll or focus: the frame drawn, its fade finished. */
async function settled(bar: Locator) {
	await bar.evaluate(
		(element) =>
			new Promise<void>((done) =>
				requestAnimationFrame(() =>
					requestAnimationFrame(() =>
						Promise.all(element.getAnimations().map(({ finished }) => finished)).then(() => done()),
					),
				),
			),
	);
}

/** Whether the bar is on screen: it slides up out of view as it fades. */
const barShown = async (bar: Locator) => {
	await settled(bar);
	const box = await bar.boundingBox();
	return box !== null && box.y + box.height > 1;
};

async function scrollBy(page: Page, key: 'PageDown' | 'PageUp') {
	const before = await page.evaluate(() => window.scrollY);
	await page.keyboard.press(key);
	await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
}

// The workspace and the Reader link to each other (REQ-87-1)

Then(
	'it has a {string} link above the right panel, and a {string} link in the left panel',
	async ({ page }, read: string, library: string) => {
		// The editor's frame has no header (#794): both are in its own panels, in the main content.
		const main = page.getByRole('main');
		await expect(main.getByRole('link', { name: read, exact: true })).toBeVisible();
		await expect(main.getByRole('link', { name: library, exact: true })).toBeVisible();
	},
);

When('I follow {string}', async ({ page }, name: string) => {
	await activate(page, page.getByRole('main').getByRole('link', { name, exact: true }));
});

Then(
	'the Reader opens, with a {string} link in its bar and another on its end card',
	async ({ page, ctx }, name: string) => {
		const reader = readerOf(page, ctx);
		await expect(page).toHaveURL(new RegExp(`${reader.address}$`));
		await expect(reader.bar.getByRole('link', { name, exact: true })).toBeVisible();
		await expect(reader.endCard.getByRole('link', { name, exact: true })).toHaveCount(1);
	},
);

When("I follow {string} in the Reader's bar", async ({ page, ctx }, name: string) => {
	await activate(page, readerOf(page, ctx).bar.getByRole('link', { name, exact: true }));
});

Then("I'm back in its workspace", async ({ page, ctx }) => {
	await expect(page).toHaveURL(new RegExp(`${new URL(comicOf(ctx), 'http://tusch').pathname}$`));
	await expect(new WorkspacePage(page).title).toBeVisible();
});

// Nothing to edit (REQ-87-3)

Then('it has no form, and no button but {string}', async ({ page }, name: string) => {
	await expect(page.locator('form')).toHaveCount(0);
	const buttons = page.getByRole('button');
	// One in the bar and one on the end card.
	await expect(buttons).toHaveCount(2);
	for (const button of await buttons.all()) {
		await expect(button).toHaveAccessibleName(name);
	}
});

Then(
	'it shows no visual descriptions, character looks, style, source, story, character list, setting or head crops',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const text = await page.locator('body').innerText();
		const hidden = [
			...comic.panels.map(({ visualDescription }) => visualDescription),
			...comic.characters.flatMap(({ look, description }) => [
				look,
				description?.masterVisualPrompt,
				description?.defaultOutfit.top,
			]),
			comic.customStyle,
			comic.panels[0]?.style?.masterStylePrompt,
			comic.source,
			comic.story,
			...(comic.setting?.locations ?? []),
		].filter((value): value is string => value !== undefined && value.trim() !== '');
		expect(hidden.length).toBeGreaterThan(0);
		for (const value of hidden) {
			expect(text).not.toContain(value);
		}
		// No character list or other section: the title and one heading per panel only.
		await expect(page.getByRole('heading')).toHaveCount(1 + comic.panels.length);
		// Only the cover and the panels' pictures: no head crops.
		const pictures = [comic.cover, ...comic.panels.map(({ image }) => image)].filter(Boolean);
		await expect(readerOf(page, ctx).images).toHaveCount(pictures.length);
	},
);

// The bar (REQ-299-1)

Then(
	'its only banner holds {string}, {string} and {string}, with no wordmark and no global navigation',
	async ({ page, ctx }, first: string, second: string, third: string) => {
		const names = [first, second, third];
		const reader = readerOf(page, ctx);
		expect(names).toEqual(ACTION_NAMES);
		await expect(reader.bar).toHaveCount(1);
		for (const action of reader.actions(reader.bar)) {
			await expect(action).toBeVisible();
		}
		await expect(page.getByRole('link', { name: m.tusch(), exact: true })).toHaveCount(0);
		await expect(page.getByRole('navigation')).toHaveCount(0);
	},
);

Then('the bar fades as I scroll down, and comes back when I scroll up', async ({ page, ctx }) => {
	const { bar } = readerOf(page, ctx);
	expect(await barShown(bar)).toBe(true);
	await scrollBy(page, 'PageDown');
	await expect.poll(() => barShown(bar)).toBe(false);
	await scrollBy(page, 'PageUp');
	await expect.poll(() => barShown(bar)).toBe(true);
});

Then(
	"the bar comes back when I Tab to it, and doesn't fade while it holds focus",
	async ({ page, ctx }) => {
		const reader = readerOf(page, ctx);
		await scrollBy(page, 'PageDown');
		await expect.poll(() => barShown(reader.bar)).toBe(false);
		const [back] = reader.actions(reader.bar);
		await tabTo(page, back);
		await expect.poll(() => barShown(reader.bar)).toBe(true);
		await scrollBy(page, 'PageDown');
		expect(await barShown(reader.bar)).toBe(true);
		await expect(back).toBeFocused();
	},
);

Then(
	'{string}, {string} and {string} are at least 36 px, with those names, and Tab reaches them',
	async ({ page, ctx }, first: string, second: string, third: string) => {
		const names = [first, second, third];
		const reader = readerOf(page, ctx);
		expect(names).toEqual(ACTION_NAMES);
		for (const action of reader.actions(reader.bar)) {
			const box = await boxOf(action);
			expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET);
			expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET);
			await tabTo(page, action);
		}
	},
);

// The end card (REQ-299-2, REQ-474-1)

When('I read it to the end', async ({ page, ctx }) => {
	const reader = await readerOf(page, ctx).goto();
	await reader.imagesLoaded();
	ctx.comic = await stored(page, ctx);
	await page.keyboard.press('End');
	// Settled at the page's end, so what a step measures there no longer moves.
	await expect
		.poll(() =>
			page.evaluate(
				() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1,
			),
		)
		.toBe(true);
	await expect(reader.endCard).toBeInViewport();
});

Then(
	/^after the last panel it shows "([^"]*)", (the panel count|"[^"]*"), and "([^"]*)", "([^"]*)" and "([^"]*)"$/,
	async (
		{ page, ctx },
		end: string,
		count: string,
		first: string,
		second: string,
		third: string,
	) => {
		const names = [first, second, third];
		const reader = readerOf(page, ctx);
		const comic = ctx.comic!;
		expect(names).toEqual(ACTION_NAMES);
		await expect(reader.endCard.getByText(end, { exact: true })).toBeVisible();
		const panels = comic.panels.length;
		const counted =
			count === 'the panel count' ? m.panelCountMany({ count: panels }) : count.slice(1, -1);
		await expect(reader.endCard.getByText(counted, { exact: true })).toBeVisible();
		for (const action of reader.actions(reader.endCard)) {
			await expect(action).toBeVisible();
		}
		// Both measured at once, so a scroll still settling can't move one between them.
		const lastPanel = await reader.panelSection(panels).elementHandle();
		const gap = await reader.endCard.evaluate(
			(card, last) =>
				card.getBoundingClientRect().top - (last?.getBoundingClientRect().bottom ?? 0),
			lastPanel,
		);
		expect(gap).toBeGreaterThanOrEqual(-1);
	},
);

Then(
	'"Library" opens my library, and "Back to editing" opens its workspace',
	async ({ page, ctx }) => {
		const reader = readerOf(page, ctx);
		const [back, , library] = reader.actions(reader.endCard);
		await tabTo(page, library);
		await activate(page, library);
		await expect(page).toHaveURL(/\/$/);
		await reader.goto();
		await tabTo(page, back);
		await activate(page, back);
		await expect(page).toHaveURL(new RegExp(`${new URL(comicOf(ctx), 'http://tusch').pathname}$`));
		await expect(new WorkspacePage(page).title).toBeVisible();
	},
);

Then(
	"the end card's actions are {string}, {string} and {string}, in that order on screen and by Tab",
	async ({ page, ctx }, first: string, second: string, third: string) => {
		const names = [first, second, third];
		const reader = readerOf(page, ctx);
		expect(names).toEqual(ACTION_NAMES);
		const actions = reader.actions(reader.endCard);
		const boxes = await Promise.all(actions.map(boxOf));
		for (let i = 1; i < boxes.length; i++) {
			const [before, box] = [boxes[i - 1]!, boxes[i]!];
			// Left to right on a row, or the next row down when they wrap.
			expect(box.y > before.y + before.height - 1 || box.x > before.x).toBe(true);
		}
		await tabTo(page, actions[0]);
		for (const action of actions.slice(1)) {
			await page.keyboard.press('Tab');
			await expect(action).toBeFocused();
		}
	},
);
