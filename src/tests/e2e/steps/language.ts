import { m } from '#lib/paraglide/messages.js';
import {
	baseLocale,
	deLocalizeHref,
	locales,
	localizeHref,
	type Locale,
} from '#lib/paraglide/runtime.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';
import { activate, typeInto } from '../keyboard';
import { HeaderPage } from '../utils/headerPage';

// The wide header has both language links; a phone's has one link to the other language (REQ-294-4).
const WIDE = { width: 1024, height: 768 };
const PHONE = { width: 320, height: 640 };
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

/** The page of the comic an earlier step made, at phone width, in the given language. */
async function openComicOnPhone(page: Page, ctx: Ctx, locale: Locale) {
	await page.setViewportSize(PHONE);
	const path = localizeHref(`/comic/${comicFrom(ctx).id}`, { locale });
	await gotoHydrated(page, path);
}

When('I open its page on a phone', async ({ page, ctx }) => {
	await openComicOnPhone(page, ctx, baseLocale);
});

Given("I'm on its page on a phone", async ({ page, ctx }) => {
	await openComicOnPhone(page, ctx, baseLocale);
});

Given("I'm on its page in Swedish on a phone", async ({ page, ctx }) => {
	await openComicOnPhone(page, ctx, SWEDISH);
});

/** The language the page is in now, from <html lang>. */
async function currentLocale(page: Page): Promise<Locale> {
	const lang = await page.locator('html').getAttribute('lang');
	return locales.find((locale) => locale === lang) ?? baseLocale;
}

const LANGUAGE_NAMES = {
	EN: (locale: Locale) => m.languageEnglish({}, { locale }),
	SV: (locale: Locale) => m.languageSwedish({}, { locale }),
} as const;

function languageLink(page: Page, abbreviation: string, locale: Locale) {
	const name = LANGUAGE_NAMES[abbreviation as keyof typeof LANGUAGE_NAMES];
	if (!name) {
		throw new Error(`Unknown language "${abbreviation}"`);
	}
	return new HeaderPage(page).bannerLink(name(locale));
}

Then(
	'the header shows {string}, {string}, the Create New Comic and Settings icons and the Theme button, in that order on one row',
	async ({ page }, wordmark: string, abbreviation: string) => {
		const header = new HeaderPage(page);
		const items = [
			header.bannerLink(wordmark),
			languageLink(page, abbreviation, baseLocale),
			header.bannerLink(m.createNewComic()),
			header.bannerLink(m.settings()),
			header.banner.getByRole('button', { name: m.theme() }),
		];
		await expect(languageLink(page, abbreviation, baseLocale)).toContainText(abbreviation);

		const boxes = [];
		for (const item of items) {
			await expect(item).toBeVisible();
			const box = await item.boundingBox();
			expect(box).not.toBeNull();
			boxes.push(box);
		}
		// One row: the items' vertical centres agree, and they follow each other left to right.
		const centres = boxes.map((box) => (box ? box.y + box.height / 2 : NaN));
		for (const centre of centres) {
			expect(Math.abs(centre - centres[0])).toBeLessThan(8);
		}
		const lefts = boxes.map((box) => box?.x ?? NaN);
		expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
	},
);

Then(
	"it doesn't show {string} or the Comics and Settings links",
	async ({ page }, abbreviation: string) => {
		const header = new HeaderPage(page);
		await expect(languageLink(page, abbreviation, baseLocale)).toHaveCount(0);
		await expect(header.mainNav()).toBeHidden();
		await expect(header.languageNav()).toBeHidden();
	},
);

When('I choose {string} in the header', async ({ page }, abbreviation: string) => {
	const link = languageLink(page, abbreviation, await currentLocale(page));
	await expect(link).toContainText(abbreviation);
	await activate(page, link);
});

Then("the comic's page is in English", async ({ page }) => {
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	await expect(page.locator('html')).toHaveAttribute('lang', baseLocale);
	expect(new URL(page.url()).pathname.startsWith(`/${SWEDISH}`)).toBe(false);
});

Then(
	'the header offers {string} instead of {string}',
	async ({ page }, offered: string, gone: string) => {
		const locale = await currentLocale(page);
		const link = languageLink(page, offered, locale);
		await expect(link).toBeVisible();
		await expect(link).toContainText(offered);
		await expect(languageLink(page, gone, locale)).toHaveCount(0);
	},
);
