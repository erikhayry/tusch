// The Library's filters in its side panel (#788).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { tabTo } from '../../keyboard';
import { storedComic } from '../../storage';
import { VIEWS } from '../../views';
import { LibraryPage } from '../pages/libraryPage';

/** The library, opened unless it is already showing. */
async function libraryOf(page: Page) {
	const library = new LibraryPage(page);
	if (new URL(page.url()).pathname !== '/') {
		await library.goto();
	}
	await expect(library.heading).toBeVisible();
	return library;
}

/** The first comic's title, as its series is named. */
const firstTitle = async (page: Page, ctx: Ctx) =>
	(await storedComic(page, (ctx.comicUrls ?? [ctx.comicUrl])[0]!)).title;

/** The quick strip's title: the strip is the scenario's last comic. */
const stripTitle = async (page: Page, ctx: Ctx) => (await storedComic(page, ctx.comicUrl!)).title;

/**
 * Chooses a filter by keyboard: Tab reaches the chosen one (a roving tabindex), and the
 * arrow keys move and pick, as a radio group does.
 */
async function chooseFilter(page: Page, label: string) {
	const library = await libraryOf(page);
	const target = library.filter(label);
	await expect(target).toBeVisible();
	await tabTo(page, library.filters.getByRole('radio', { checked: true }));
	for (let step = 0; step < 10 && (await target.getAttribute('aria-checked')) !== 'true'; step++) {
		await page.keyboard.press('ArrowDown');
	}
	await expect(target).toHaveAttribute('aria-checked', 'true');
	return library;
}

async function expectChosen(library: LibraryPage, label: string) {
	await expect(library.filter(label)).toHaveAttribute('aria-checked', 'true');
	await expect(library.filters.getByRole('radio', { checked: true })).toHaveCount(1);
}

Then(
	/^the side panel offers "([^"]*)" (\d+), "([^"]*)" (\d+) and the first comic's title as a series with (\d+), with "([^"]*)" chosen$/,
	async ({ page, ctx }, all, allCount, strips, stripCount, seriesCount, chosen) => {
		const library = await libraryOf(page);
		const series = m.seriesFilter({ title: await firstTitle(page, ctx) });
		await expect(library.filters.getByRole('radio')).toHaveText([
			`${all} ${allCount}`,
			`${strips} ${stripCount}`,
			`${series} ${seriesCount}`,
		]);
		await expectChosen(library, chosen);
	},
);

When("I choose {string} in my library's side panel", async ({ page }, label: string) => {
	await chooseFilter(page, label);
});

Given("I chose {string} in my library's side panel", async ({ page }, label: string) => {
	await chooseFilter(page, label);
});

When("I choose the first comic's series in my library's side panel", async ({ page, ctx }) => {
	await chooseFilter(page, m.seriesFilter({ title: await firstTitle(page, ctx) }));
});

Then(
	'I see only the quick strip, and {string} is marked as chosen',
	async ({ page, ctx }, label: string) => {
		const library = await libraryOf(page);
		await expect(library.tiles).toHaveCount(1);
		await expect(library.tile(await stripTitle(page, ctx))).toHaveCount(1);
		await expectChosen(library, label);
	},
);

Then('I see both comics again', async ({ page }) => {
	await expect((await libraryOf(page)).tiles).toHaveCount(2);
});

Then(
	'I see its {int} episodes as single tiles, the first one first',
	async ({ page, ctx }, episodes: number) => {
		const library = await libraryOf(page);
		await expect(library.tiles).toHaveCount(episodes);
		await expect(library.seriesButtons).toHaveCount(0);
		await expect(library.tiles.first().getByRole('heading', { level: 2 })).toHaveText(
			await firstTitle(page, ctx),
		);
	},
);

When('I delete the quick strip from my library', async ({ page, ctx }) => {
	const library = await libraryOf(page);
	await library.delete(library.tile(await stripTitle(page, ctx)));
});

Then(
	'the side panel no longer offers {string}, and {string} is chosen',
	async ({ page }, gone: string, chosen: string) => {
		const library = await libraryOf(page);
		await expect(library.filter(gone)).toHaveCount(0);
		await expectChosen(library, chosen);
	},
);

When(
	'I open my library on a {int} px wide screen and choose {string} with the keyboard',
	async ({ page }, width: number, label: string) => {
		await page.setViewportSize({ width, height: 800 });
		await gotoHydrated(page, VIEWS.library);
		await chooseFilter(page, label);
	},
);

Then(
	'I see only the quick strip, a screen reader hears which filter is chosen, and nothing scrolls sideways',
	async ({ page, ctx }) => {
		const library = await libraryOf(page);
		await expect(library.tiles).toHaveCount(1);
		await expect(library.tile(await stripTitle(page, ctx))).toHaveCount(1);
		// Focus stays on the chosen filter, which says it is checked, in the group named "Show".
		const chosen = library.filter(m.quickStrips());
		await expect(chosen).toBeFocused();
		await expect(chosen).toHaveAttribute('aria-checked', 'true');
		await expect(library.filters).toBeVisible();
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
		).toBe(0);
	},
);
