import { m } from '#lib/paraglide/messages.js';
import { baseLocale, deLocalizeHref, locales, type Locale } from '#lib/paraglide/runtime.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';
import { activate, typeInto } from '../keyboard';
import { HeaderPage } from '../utils/headerPage';

// The language links are hidden at 320 px (REQ-294-4), so a user chooses on a wide screen.
const WIDE = { width: 1024, height: 768 };
const SWEDISH: Locale = locales.find((locale) => locale !== baseLocale) ?? baseLocale;

/** Remember the page a step landed on, for "every page I land on …". */
async function land(page: Page, ctx: Ctx) {
	// Stop at the first page in the wrong language: the next link would be in English too.
	await expectSwedish(page);
	const lang = await page.locator('html').getAttribute('lang');
	ctx.landed = [...(ctx.landed ?? []), { path: new URL(page.url()).pathname, lang }];
}

async function expectSwedish(page: Page) {
	await expect(page.locator('html')).toHaveAttribute('lang', SWEDISH);
	const { pathname } = new URL(page.url());
	expect(pathname === `/${SWEDISH}` || pathname.startsWith(`/${SWEDISH}/`)).toBe(true);
}

Given('I chose Swedish', async ({ page }) => {
	await page.setViewportSize(WIDE);
	if (!page.url().startsWith('http')) {
		await gotoHydrated(page, '/');
	}
	const header = new HeaderPage(page);
	await activate(page, header.languageNav().getByRole('link', { name: m.languageSwedish() }));
	await expectSwedish(page);
});

When('I make a comic from the article {string}', async ({ page }, url: string) => {
	const header = new HeaderPage(page);
	await activate(page, header.bannerLink(m.createNewComic({}, { locale: SWEDISH })));
	await typeInto(
		page,
		page.getByRole('textbox', { name: new RegExp(m.urlToSource({}, { locale: SWEDISH })) }),
		url,
	);
	await activate(
		page,
		page.getByRole('button', { name: m.createComicSubmit({}, { locale: SWEDISH }) }),
	);
});

Then("the comic's page is in Swedish", async ({ page }) => {
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	await expectSwedish(page);
});

When(
	'I open it from my library, open its first panel, go back to the comic, read it and go to {string}',
	async ({ page, ctx, $testInfo }, destination: string) => {
		// Six pages in a row, each waiting for hydration; test.slow() in a step doesn't extend
		// the 30 s limit, so set it on the test (as steps/explore.ts does).
		$testInfo.setTimeout(120_000);
		const comic = comicFrom(ctx);
		const locale = SWEDISH;
		const t = { locale };
		const header = new HeaderPage(page);

		await activate(page, header.mainNav(locale).getByRole('link', { name: m.comics({}, t) }));
		await land(page, ctx);

		await activate(page, page.getByRole('link', { name: m.editComic({ title: comic.title }, t) }));
		await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}$`));
		await land(page, ctx);

		await activate(page, page.getByRole('link', { name: comic.panels[0].editorialTitle }));
		await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}/[^/]+$`));
		await land(page, ctx);

		const crumbs = page.getByRole('navigation', { name: m.breadcrumb({}, t) });
		await activate(page, crumbs.getByRole('link', { name: comic.title, exact: true }));
		await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}$`));
		await land(page, ctx);

		// The comic page's link to the viewer is "View comic"; "Read this comic" is on the panel page.
		await activate(page, page.getByRole('link', { name: m.viewComic({}, t) }));
		await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}/view$`));
		await land(page, ctx);

		await activate(page, page.getByRole('link', { name: destination }));
		await expect(page).toHaveURL((url) => deLocalizeHref(url.pathname) === '/');
		await land(page, ctx);
	},
);

Then('every page I land on is in Swedish', async ({ ctx }) => {
	expect(ctx.landed).toHaveLength(6);
	for (const { path, lang } of ctx.landed ?? []) {
		expect(path, `the page ${path}`).toMatch(new RegExp(`^/${SWEDISH}(/|$)`));
		expect(lang, `<html lang> of ${path}`).toBe(SWEDISH);
	}
});

Then('I am on the {string} page in Swedish', async ({ page }, heading: string) => {
	await expect(page).toHaveURL((url) => deLocalizeHref(url.pathname) === '/comic/create');
	await expectSwedish(page);
	await expect(page.getByRole('heading', { name: heading })).toBeVisible();
});
