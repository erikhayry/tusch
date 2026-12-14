import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When, type Ctx } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';

const REM = 16;

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('expected a visible element');
	}
	return box;
}

const headerBar = (page: Page) => page.getByRole('banner').locator(':scope > div');

// Only the views of a comic need one.
const VIEWS: Record<string, (ctx: Ctx) => string> = {
	'the create page': () => '/comic/create',
	'its raw view': (ctx) => `/comic/${comicFrom(ctx).id}/raw`,
	'the viewer': (ctx) => `/comic/${comicFrom(ctx).id}/view`,
	Settings: () => '/settings',
};

// "my library", "the comic page" and "its first panel" at a width have steps of their own
// (library.ts, cardLayout.ts, panelList.ts).
When(
	/^I open (the create page|its raw view|the viewer|Settings) on a (\d+) px wide screen$/,
	async ({ page, ctx }, view: string, width: number) => {
		await page.setViewportSize({ width: Number(width), height: 1200 });
		await gotoHydrated(page, VIEWS[view]?.(ctx) ?? '/');
	},
);

Then(
	'the main content is 1900 px wide and centred, and the header bar has the same edges',
	async ({ page }) => {
		const width = page.viewportSize()?.width ?? 0;
		const cap = 118.75 * REM;
		const main = await boxOf(page.locator('main'));
		const bar = await boxOf(headerBar(page));
		expect(main.width).toBe(cap);
		expect(main.x).toBe((width - cap) / 2);
		expect(bar.x).toBe(main.x);
		expect(bar.width).toBe(main.width);
	},
);

Then('the main content fills the window', async ({ page }) => {
	expect((await boxOf(page.locator('main'))).width).toBe(page.viewportSize()?.width);
});

Then('the main content and the reader bar are 70rem wide', async ({ page }) => {
	expect((await boxOf(page.locator('main'))).width).toBe(70 * REM);
	expect((await boxOf(headerBar(page))).width).toBe(70 * REM);
});

Then('the settings form is 45rem wide', async ({ page }) => {
	expect((await boxOf(page.getByRole('main').locator(':scope > div'))).width).toBe(45 * REM);
});

Then('the side column is 22rem wide and the main column takes the rest', async ({ page }) => {
	// The side column comes first (#473).
	const [side, main] = await page.locator('.overview > .column').all();
	if (!side || !main) {
		throw new Error('the comic page needs two columns');
	}
	const overview = await boxOf(page.locator('.overview'));
	expect((await boxOf(side)).width).toBe(22 * REM);
	expect((await boxOf(main)).width).toBeGreaterThan(overview.width - 22 * REM - 3 * REM);
});

Then('the panel image column is 20rem wide', async ({ page }) => {
	// Portrait only: a "Portrait and landscape" comic shows two images side by side, not one column.
	const pictures = page.locator('.pictures');
	await expect(pictures).toBeVisible();
	expect((await boxOf(pictures)).width).toBe(20 * REM);
});
