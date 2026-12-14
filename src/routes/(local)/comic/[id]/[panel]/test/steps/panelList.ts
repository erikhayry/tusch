import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { addPanelThroughPopup } from '../../../../../../../tests/e2e/addPanel';
import { analyzeSettled } from '../../../../../../../tests/e2e/axe';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { budgetSetupStep, storedComic } from '../../../../../../../tests/e2e/createdComic';
import { tabTo } from '../../../../../../../tests/e2e/keyboard';
import { PanelCardsPage } from '../utils/panelCardsPage';

const cardsOf = (page: Page, ctx: Ctx) => new PanelCardsPage(page, comicFrom(ctx).id);

/** The names the list's links should have: "Panel N" and the title, if there is one. */
const linkNames = (titles: string[]) =>
	titles.map((title, index) =>
		title ? `${m.panel({ number: index + 1 })} ${title}` : m.panel({ number: index + 1 }),
	);

async function storedTitles(page: Page, ctx: Ctx) {
	return (await storedComic(page, comicFrom(ctx).id)).panels.map((p) => p.editorialTitle);
}

const addButton = (page: Page, where: 'before' | 'after', number: number) =>
	page.getByRole('button', {
		name: where === 'before' ? m.addPanelBefore({ number }) : m.addPanelAfter({ number }),
		exact: true,
	});

When(
	/^I open panel 1 and (look at the panel list|add a panel (?:before panel 1|after panel 1|after the last panel))$/,
	async ({ page, ctx }, action: string) => {
		const cards = cardsOf(page, ctx);
		await cards.open(0);
		ctx.panelTitles = await storedTitles(page, ctx);
		ctx.url = page.url();
		if (action === 'look at the panel list') {
			return;
		}
		const count = ctx.panelTitles.length;
		const button = action.endsWith('before panel 1')
			? addButton(page, 'before', 1)
			: addButton(page, 'after', action.endsWith('panel 1') ? 1 : count);
		await addPanelThroughPopup(page, button);
		await expect(page.getByRole('progressbar')).toBeHidden();
		await expect(cards.items).toHaveCount(count + 1);
	},
);

Then(
	'it offers to add a panel before panel 1 once, and after each panel once',
	async ({ page, ctx }) => {
		const cards = cardsOf(page, ctx);
		const count = (ctx.panelTitles ?? []).length;
		expect(count).toBeGreaterThan(0);
		const all = cards.list.getByRole('button', { name: /^Add panel/i });
		await expect(all).toHaveCount(count + 1);
		await expect(addButton(page, 'before', 1)).toHaveCount(1);
		for (let number = 1; number <= count; number++) {
			await expect(addButton(page, 'after', number)).toHaveCount(1);
		}
	},
);

/** The list's links after the new, untitled panel went in at `index`. */
const expectedAfterInsert = (ctx: Ctx, index: number) => {
	const titles = [...(ctx.panelTitles ?? [])];
	titles.splice(index, 0, '');
	return linkNames(titles);
};

Then(
	/^the new panel is (panel \d+|the last panel) in the list, the others keep their order, and I am still on the same page$/,
	async ({ page, ctx }, place: string) => {
		const count = (ctx.panelTitles ?? []).length;
		const index = place === 'the last panel' ? count : Number(place.slice('panel '.length)) - 1;
		ctx.expectedLinks = expectedAfterInsert(ctx, index);
		await expect(cardsOf(page, ctx).items.getByRole('link')).toHaveText(ctx.expectedLinks);
		expect(page.url()).toBe(ctx.url);
	},
);

Then('after a reload the panel list keeps that order', async ({ page, ctx }) => {
	await page.reload();
	await expect(cardsOf(page, ctx).items.getByRole('link')).toHaveText(ctx.expectedLinks ?? []);
});

Then(
	"the new panel's link in the panel list is named {string}, and the page has no accessibility violations",
	async ({ page, ctx }, name: string) => {
		expect(name).toBe(m.panel({ number: 1 }));
		expect((await storedTitles(page, ctx))[0]).toBe('');
		await expect(cardsOf(page, ctx).link(0)).toHaveAccessibleName(name);
		const { violations } = await analyzeSettled(page);
		expect(violations.map(({ id }) => id)).toEqual([]);
	},
);

// REQ-238-1

Then(
	"panel 1's card is one link, named {string} and its title, showing its image with an empty alt text",
	async ({ page, ctx }, name: string) => {
		expect(name).toBe(m.panel({ number: 1 }));
		const cards = cardsOf(page, ctx);
		const [title] = await storedTitles(page, ctx);
		await expect(cards.items.first().getByRole('link')).toHaveCount(1);
		await expect(cards.link(0)).toHaveAccessibleName(`${name} ${title}`);
		const image = cards.link(0).locator('img');
		await expect(image).toHaveCount(1);
		await expect(image).toHaveAttribute('alt', '');
		await expect(image).toBeVisible();
	},
);

Then(
	'every other card is one link, named {string} and its title, showing an empty 2:3 placeholder that screen readers skip, as big as that image',
	async ({ page, ctx }, name: string) => {
		expect(name).toBe('Panel <number>');
		const cards = cardsOf(page, ctx);
		const titles = await storedTitles(page, ctx);
		expect(titles.length).toBeGreaterThanOrEqual(3);
		const imageBox = await cards.link(0).locator('img').boundingBox();
		for (const [index, expected] of linkNames(titles).entries()) {
			if (index === 0) {
				continue;
			}
			const link = cards.link(index);
			await expect(cards.items.nth(index).getByRole('link')).toHaveCount(1);
			await expect(link).toHaveAccessibleName(expected);
			await expect(link.locator('img')).toHaveCount(0);
			const placeholder = link.locator('span[aria-hidden="true"]');
			await expect(placeholder).toHaveCount(1);
			await expect(placeholder).toHaveText('');
			const box = await placeholder.boundingBox();
			expect(box?.width).toBeGreaterThan(0);
			expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(2 / 3, 1);
			expect(box?.width).toBeCloseTo(imageBox?.width ?? -1, 0);
			expect(box?.height).toBeCloseTo(imageBox?.height ?? -1, 0);
		}
	},
);

// REQ-238-2

Given('I added panels until it has {int}', async ({ page, ctx, $testInfo }, count: number) => {
	// Each panel goes in through the add-panel popup, as a user adds it.
	$testInfo.setTimeout($testInfo.timeout + count * 5_000);
	budgetSetupStep();
	const cards = cardsOf(page, ctx);
	await cards.open(0);
	await cards.addPanelsUntil(count);
	ctx.comic = await storedComic(page, comicFrom(ctx).id);
});

When(
	/^I open its (first|second|last) panel on a (\d+) px wide screen$/,
	async ({ page, ctx }, which: string, width: number) => {
		await page.setViewportSize({ width: Number(width), height: Number(width) >= 768 ? 920 : 640 });
		const index = { first: 0, second: 1, last: comicFrom(ctx).panels.length - 1 }[which] ?? 0;
		await cardsOf(page, ctx).open(index);
		ctx.openedPanel = index + 1;
	},
);

Then(
	'the panel list is one row above the panel that scrolls inside its own box, and the page does not scroll sideways',
	async ({ page, ctx }) => {
		const cards = cardsOf(page, ctx);
		await expect(cards.items).toHaveCount(comicFrom(ctx).panels.length);
		expect(await cards.rowSpread()).toBeLessThanOrEqual(1);
		const { scrollWidth, clientWidth } = await cards.scrollSize();
		expect(scrollWidth).toBeGreaterThan(clientWidth);
		// Above the panel, not beside it: the list ends before the panel's heading starts.
		const listBox = await cards.list.boundingBox();
		// Every panel, titled or not, starts with its "Panel N of M" line (REQ-298-1).
		const total = comicFrom(ctx).panels.length;
		const number = ctx.openedPanel ?? 1;
		const headingBox = await page
			.getByText(m.panelOfTotal({ number, total }), { exact: true })
			.boundingBox();
		expect((listBox?.y ?? Infinity) + (listBox?.height ?? 0)).toBeLessThanOrEqual(
			headingBox?.y ?? -1,
		);
		const doc = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			clientWidth: document.documentElement.clientWidth,
		}));
		expect(doc.scrollWidth).toBeLessThanOrEqual(doc.clientWidth);
	},
);

Then(
	'the last card is in view and is the only one marked as the current page',
	async ({ page, ctx }) => {
		const cards = cardsOf(page, ctx);
		const last = cards.link(comicFrom(ctx).panels.length - 1);
		await expect.poll(() => cards.isInsideListBox(last)).toBe(true);
		await expect(last).toHaveAttribute('aria-current', 'page');
		await expect(cards.list.locator('a[aria-current]')).toHaveCount(1);
	},
);

Then(
	'Tab reaches every card link and add-panel button in order, each with a focus ring, bringing each card into view',
	async ({ page, ctx }) => {
		const cards = cardsOf(page, ctx);
		const count = comicFrom(ctx).panels.length;
		const last = cards.link(count - 1);
		// On the first panel the last card is off-screen; focus has to bring it into view.
		expect(await cards.isInsideListBox(last)).toBe(false);
		const controls = await cards.controls.all();
		// One link per card plus the "after" buttons and the first card's "before" button.
		expect(controls).toHaveLength(count * 2 + 1);
		for (const control of controls) {
			await tabTo(page, control);
			// An outline (links, app.css) or shadcn-svelte's ring, a box-shadow (buttons).
			const ring = await control.evaluate((el) => {
				const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(el);
				return (outlineStyle !== 'none' && parseFloat(outlineWidth) > 0) || boxShadow !== 'none';
			});
			expect(ring).toBe(true);
			if ((await control.evaluate((el) => el.tagName)) === 'A') {
				await expect.poll(() => cards.isInsideListBox(control)).toBe(true);
			}
		}
	},
);

Then(
	'the top bar and the panel list stay at the top when I scroll to the bottom',
	async ({ page, ctx }) => {
		const cards = cardsOf(page, ctx);
		const height = page.viewportSize()?.height ?? 0;
		const back = page.getByRole('link', { name: m.backToComic(), exact: true });
		await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
		for (const [target, within] of [
			[back, height / 4],
			[cards.list, height / 2],
		] as const) {
			const box = await target.boundingBox();
			expect(box?.y).toBeGreaterThanOrEqual(0);
			expect(box?.y).toBeLessThan(within);
		}
	},
);
