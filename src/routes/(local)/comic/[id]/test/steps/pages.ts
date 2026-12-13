import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { deletePanel } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import {
	holdsLocator,
	layoutLabel,
	pageLayoutSelect,
	selectedLayout,
	setPageLayout,
} from '../../../../../../tests/e2e/pages';

/** "1, 2 and 3" or "1 and 2": the panel numbers a scenario reads. */
const numbersIn = (text: string) => text.match(/\d+/g)?.map(Number) ?? [];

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
	for (let number = 1; number <= comicFrom(ctx).panels.length; number++) {
		await expect(holdsLocator(page, [number])).toBeVisible();
	}
});

Then("page {int}'s layout is {string}", async ({ page }, number: number, layout: string) => {
	await expect(pageLayoutSelect(page, number)).toBeVisible();
	await expect.poll(() => selectedLayout(page, number)).toBe(layoutLabel(layout));
});

Then(/^page (\d+) holds panels? ([\d, and]+)$/, async ({ page }, number: string, list: string) => {
	const panels = numbersIn(list);
	await expect(pageLayoutSelect(page, Number(number))).toBeVisible();
	await expect(holdsLocator(page, panels)).toBeVisible();
});

Then(
	/^page (\d+) holds panel (\d+) and its layout is "([^"]+)"$/,
	async ({ page }, number: string, panel: string, layout: string) => {
		await expect(holdsLocator(page, [Number(panel)])).toBeVisible();
		await expect.poll(() => selectedLayout(page, Number(number))).toBe(layoutLabel(layout));
	},
);

Then(
	'page {int} holds the panels that were {int} and {int}',
	async ({ page, ctx }, number: number, first: number, second: number) => {
		// Numbers are by position, so after the delete the two panels are 1 and 2 …
		await expect(holdsLocator(page, [number, number + 1])).toBeVisible();
		// … and they are the ones that came after the deleted panel, in order.
		const { panels } = comicFrom(ctx);
		const strip = page.getByRole('list', { name: m.panels(), exact: true }).getByRole('link');
		await expect(strip).toHaveCount(panels.length - 1);
		await expect(strip.nth(0)).toHaveAccessibleName(panels[first - 1].editorialTitle);
		await expect(strip.nth(1)).toHaveAccessibleName(panels[second - 1].editorialTitle);
	},
);
