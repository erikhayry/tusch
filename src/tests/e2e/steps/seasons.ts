import { m } from '#lib/paraglide/messages.js';
import { baseLocale, localizeHref, locales, type Locale } from '#lib/paraglide/runtime.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';

/** The language the page is in now, from <html lang>. */
async function currentLocale(page: Page): Promise<Locale> {
	const lang = await page.locator('html').getAttribute('lang');
	return locales.find((locale) => locale === lang) ?? baseLocale;
}

When('I open its first panel', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const [first] = comic.panels;
	if (!first) {
		throw new Error('the comic has no panel');
	}
	// The URL decides the language, so keep the one the user chose.
	const locale = await currentLocale(page);
	await gotoHydrated(page, localizeHref(`/comic/${comic.id}/${first.id}`, { locale }));
});

Then(
	'its scene shows {string} and {string}',
	async ({ page }, timeOfDay: string, season: string) => {
		const locale = await currentLocale(page);
		const scene = page.getByRole('heading', { name: m.scene({}, { locale }), exact: true });
		await expect(scene).toBeVisible();
		for (const badge of [timeOfDay, season]) {
			await expect(page.getByText(badge, { exact: true })).toBeVisible();
		}
	},
);

Given(
	'I have a Tusch comic file whose setting has every season and every time of day',
	async ({ browser, baseURL, ctx }) => {
		const { exportInFreshBrowser, jsonFile } =
			await import('../../../routes/(local)/test/steps/importComic');
		const envelope = await exportInFreshBrowser(browser, baseURL);
		const setting = {
			years: [1985],
			seasons: ['spring', 'summer', 'autumn', 'winter'],
			locations: ['Harbour'],
			timeOfDays: ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night'],
		};
		ctx.importFile = jsonFile({ ...envelope, comic: { ...envelope.comic, setting } });
	},
);

/** The words under a heading of the comic page's setting, in order. */
async function expectListUnder(page: Page, heading: string, words: string[]) {
	await expect(page.getByRole('list', { name: heading, exact: true })).toBeVisible();
	await expect(
		page.getByRole('list', { name: heading, exact: true }).getByRole('listitem'),
	).toHaveText(words);
}

Then(
	'its {string} shows the seasons {string}, {string}, {string} and {string} under {string}',
	async (
		{ page },
		setting: string,
		s1: string,
		s2: string,
		s3: string,
		s4: string,
		heading: string,
	) => {
		await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
		const locale = await currentLocale(page);
		await expect(page.getByRole('heading', { name: setting, level: 3, exact: true })).toBeVisible();
		expect(setting).toBe(m.setting({}, { locale }));
		await expectListUnder(page, heading, [s1, s2, s3, s4]);
	},
);

Then(
	'the times {string}, {string}, {string}, {string}, {string} and {string} under {string}',
	async (
		{ page },
		t1: string,
		t2: string,
		t3: string,
		t4: string,
		t5: string,
		t6: string,
		heading: string,
	) => {
		await expectListUnder(page, heading, [t1, t2, t3, t4, t5, t6]);
	},
);
