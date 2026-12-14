import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import { LandingPage } from '../../../../test/utils/landingPage';
import { EXAMPLE_KEPT, seedComics } from '../../../../../../tests/e2e/examples';
import { m } from '#lib/paraglide/messages.js';

const editButton = (page: Page) => page.getByRole('button', { name: m.editTitle() });
const titleField = (page: Page) => page.getByRole('textbox', { name: m.titleLabel() });

async function startEditing(page: Page, comicId: string, text: string) {
	if (!page.url().endsWith(`/comic/${comicId}`)) {
		await gotoHydrated(page, `/comic/${comicId}`);
	}
	await activate(page, editButton(page));
	await typeInto(page, titleField(page), text);
}

export async function changeTitle(page: Page, comicId: string, text: string) {
	await startEditing(page, comicId, text);
	await activate(page, page.getByRole('button', { name: m.saveTitle() }));
}

Given('I open an example comic', async ({ page, ctx }) => {
	// A returning visitor's example they once changed: the app keeps it as an ordinary comic.
	await seedComics(page, [EXAMPLE_KEPT]);
	ctx.comic = EXAMPLE_KEPT;
	await gotoHydrated(page, `/comic/${EXAMPLE_KEPT.id}`);
});

// Registered for both keywords: "Given I changed …" and "When I change …" are one action.
for (const [keyword, step] of [
	['I change its title to {string}', When],
	['I changed its title to {string}', Given],
] as const) {
	step(keyword, async ({ page, ctx }, text: string) => {
		await changeTitle(page, comicFrom(ctx).id, text);
	});
}

When('I reload the page', async ({ page }) => {
	await gotoHydrated(page, page.url());
});

When('I start editing its title, type {string} and cancel', async ({ page, ctx }, text: string) => {
	await startEditing(page, comicFrom(ctx).id, text);
	await activate(page, page.getByRole('button', { name: m.cancel() }));
});

Then('the comic page shows the title {string}', async ({ page }, title: string) => {
	await expect(page.getByRole('heading', { name: title, level: 1, exact: true })).toBeVisible();
});

Then('the comic page still shows its original title', async ({ page, ctx }) => {
	await expect(
		page.getByRole('heading', { name: comicFrom(ctx).title, level: 1, exact: true }),
	).toBeVisible();
});

Then('my library shows {string}', async ({ page }, title: string) => {
	const landingPage = await new LandingPage(page).goto();
	await expect(landingPage.card(title)).toBeVisible();
});

Then('I see {string}', async ({ page }, text: string) => {
	await expect(page.getByText(text, { exact: true })).toBeVisible();
});

Then('the comic keeps its original title', async ({ page, ctx }) => {
	await expect(
		page.getByRole('heading', { name: comicFrom(ctx).title, level: 1, exact: true }),
	).toBeVisible();
});

Then("the page doesn't scroll sideways", async ({ page }) => {
	await expect
		.poll(() =>
			page.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
			),
		)
		.toBe(true);
});
