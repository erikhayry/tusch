// Folding pages in the Pages list, kept for each comic (REQ-1079-1, REQ-1079-2).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { Pages } from '../../pageLayouts';

const foldButton = (page: Page, number: number) =>
	new Pages(page)
		.pageOf(number)
		.getByRole('button', { name: m.pageNumber({ number }), exact: true });

/** A page's panels, found even while hidden: a folded page keeps them out of sight, not out of the list. */
const slotsOf = (page: Page, number: number) =>
	new Pages(page)
		.pageOf(number)
		.getByRole('list', { name: m.pageSlots({ number }), exact: true, includeHidden: true });

async function press(page: Page, number: number) {
	const button = foldButton(page, number);
	await tabTo(page, button);
	await activate(page, button);
}

async function expectFolded(page: Page, number: number, folded: boolean) {
	await expect(foldButton(page, number)).toHaveAttribute('aria-expanded', String(!folded));
	if (folded) {
		await expect(slotsOf(page, number)).toBeHidden();
	} else {
		await expect(slotsOf(page, number)).toBeVisible();
	}
}

const pageNumber = (name: string) => Number(/^Page (\d+)$/.exec(name)?.[1]);

When('I press {string} in the Pages list', async ({ page }, name: string) => {
	await press(page, pageNumber(name));
});

When(/^I press "(Page \d+)" again$/, async ({ page }, name: string) => {
	await press(page, pageNumber(name));
});

Then(
	"page {int}'s panels are hidden in the list, its layout still shows, and the other pages stay open",
	async ({ page }, number: number) => {
		const pages = new Pages(page);
		await expectFolded(page, number, true);
		await expect(pages.pageOf(number).getByText(m.layoutOne(), { exact: true })).toBeVisible();
		const total = await pages.all.count();
		expect(total).toBeGreaterThan(1);
		for (let other = 1; other <= total; other++) {
			if (other !== number) {
				await expectFolded(page, other, false);
			}
		}
	},
);

Then("page {int}'s panels show again", async ({ page }, number: number) => {
	await expectFolded(page, number, false);
});

Given('I made two Pages comics from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comicUrls = [
		await createComic(page, { source: url, format: 'both' }),
		await createComic(page, { source: url, format: 'both' }),
	];
});

Given('I folded page {int} of the first comic', async ({ page, ctx }, number: number) => {
	await gotoHydrated(page, ctx.comicUrls![0]!);
	await press(page, number);
	await expectFolded(page, number, true);
});

When('I reload it', async ({ page }) => {
	await page.reload();
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
});

Then('page {int} is still folded', async ({ page }, number: number) => {
	await expectFolded(page, number, true);
});

When('I open the second comic', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrls![1]!);
});

Then('all its pages are open', async ({ page }) => {
	const pages = new Pages(page);
	await expect(pages.all.first()).toBeVisible();
	const total = await pages.all.count();
	expect(total).toBeGreaterThan(1);
	for (let number = 1; number <= total; number++) {
		await expectFolded(page, number, false);
	}
});
