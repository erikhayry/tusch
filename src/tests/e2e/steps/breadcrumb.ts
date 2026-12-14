import { m } from '#lib/paraglide/messages.js';
import { localizeHref } from '#lib/paraglide/runtime.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When, type Ctx } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';
import { activate } from '../keyboard';

const breadcrumb = (page: Page) => page.getByRole('navigation', { name: m.breadcrumb() });

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('expected a visible element');
	}
	return box;
}

async function expectNoSidewaysScroll(page: Page) {
	const { scrollWidth, clientWidth } = await page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		clientWidth: document.documentElement.clientWidth,
	}));
	expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

/**
 * The last crumb is the current page: shadcn-svelte's `BreadcrumbPage`, a disabled link with
 * `aria-current="page"` and no href (#453).
 */
async function expectCurrentCrumb(nav: Locator, text: string) {
	const current = nav.getByRole('listitem').last();
	await expect(current).toHaveText(text);
	const page = current.locator('[aria-current="page"]');
	await expect(page).toHaveAttribute('aria-disabled', 'true');
	await expect(page).not.toHaveAttribute('href');
}

/** The comic's title as the breadcrumb shows it. */
const shownTitle = (title: string) => title || m.untitledComic();

When(
	/^I open its second panel's page on a (\d+) px wide screen$/,
	async ({ page, ctx }, width: number) => {
		const comic = comicFrom(ctx);
		await page.setViewportSize({ width: Number(width), height: 800 });
		await gotoHydrated(page, `/comic/${comic.id}/${comic.panels[1]?.id}`);
	},
);

When(
	/^I open the comic page in (English|Swedish) on a (\d+) px wide screen$/,
	async ({ page, ctx }, language: string, width: number) => {
		await page.setViewportSize({ width: Number(width), height: 800 });
		const href = `/comic/${comicFrom(ctx).id}`;
		await gotoHydrated(
			page,
			language === 'Swedish' ? localizeHref(href, { locale: 'sv-se' }) : href,
		);
	},
);

// Only "its viewer" needs a comic; the other pages open without one.
const VIEWS: Record<string, (ctx: Ctx) => string> = {
	'my library': () => '/',
	'the create page': () => '/comic/create',
	Settings: () => '/settings',
	'its viewer': (ctx) => `/comic/${comicFrom(ctx).id}/view`,
	"a comic that doesn't exist": () => '/comic/no-such-comic',
};

When(
	/^I go to (my library|the create page|Settings|its viewer|a comic that doesn't exist)$/,
	async ({ page, ctx }, view: string) => {
		await page.goto(VIEWS[view]?.(ctx) ?? '/');
	},
);

// REQ-311-1

Then(
	"the breadcrumb reads {string}, a link to my library, then the comic's title as the current page",
	async ({ page, ctx }, comics: string) => {
		expect(comics).toBe(m.comics());
		const nav = breadcrumb(page);
		await expect(nav).toBeVisible();
		await expect(nav.getByRole('listitem')).toHaveCount(2);
		await expect(nav.getByRole('link', { name: comics })).toHaveAttribute('href', '/');
		await expectCurrentCrumb(nav, shownTitle(comicFrom(ctx).title));
		await expect(nav.locator('a[href]')).toHaveCount(1);
		// shadcn-svelte's separator: a chevron icon in an aria-hidden list item (#453).
		await expect(nav.locator('li[aria-hidden="true"] svg')).toHaveCount(1);
	},
);

Then(
	"the breadcrumb reads {string} and the comic's title as links, then {string} as the current page",
	async ({ page, ctx }, comics: string, panel: string) => {
		expect([comics, panel]).toEqual([m.comics(), m.panel({ number: 2 })]);
		const comic = comicFrom(ctx);
		const nav = breadcrumb(page);
		await expect(nav.getByRole('listitem')).toHaveCount(3);
		await expect(nav.getByRole('link', { name: comics })).toHaveAttribute('href', '/');
		await expect(nav.getByRole('link', { name: comic.title, exact: true })).toHaveAttribute(
			'href',
			`/comic/${comic.id}`,
		);
		await expectCurrentCrumb(nav, panel);
	},
);

Then(
	"the breadcrumb's title link opens the comic page from the keyboard",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		await activate(page, breadcrumb(page).getByRole('link', { name: comic.title, exact: true }));
		await expect(page).toHaveURL((url) => url.pathname === `/comic/${comic.id}`);
	},
);

Then(
	'the breadcrumb sits under the wordmark row, and the page does not scroll sideways',
	async ({ page }) => {
		const nav = breadcrumb(page);
		await expect(nav).toBeVisible();
		const wordmark = await boxOf(page.getByRole('banner').getByRole('link', { name: m.tusch() }));
		expect((await boxOf(nav)).y).toBeGreaterThanOrEqual(wordmark.y + wordmark.height);
		await expectNoSidewaysScroll(page);
	},
);

// REQ-311-2

Then(
	"the breadcrumb's title link takes one line and is named with the whole title, and the page does not scroll sideways",
	async ({ page, ctx }) => {
		const nav = breadcrumb(page);
		await expect(nav.getByRole('link', { name: comicFrom(ctx).title, exact: true })).toBeVisible();
		const lineHeight = await nav.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
		expect((await boxOf(nav)).height).toBeLessThan(lineHeight * 2);
		await expectNoSidewaysScroll(page);
	},
);

Then("the breadcrumb's title link reads {string}", async ({ page, ctx }, name: string) => {
	expect(name).toBe(m.untitledComic());
	const comic = comicFrom(ctx);
	await expect(breadcrumb(page).getByRole('link', { name, exact: true })).toHaveAttribute(
		'href',
		`/comic/${comic.id}`,
	);
});

// REQ-311-3, REQ-311-4

Then('the page has a header but no breadcrumb', async ({ page }) => {
	await expect(page.getByRole('banner').first()).toBeVisible();
	await expect(breadcrumb(page)).toHaveCount(0);
});

Then('it has no {string} link', async ({ page }, name: string) => {
	expect(name).toBe(m.backToComic());
	await expect(breadcrumb(page)).toBeVisible();
	await expect(page.getByRole('link', { name })).toHaveCount(0);
});

// REQ-342-1

Then(
	'the breadcrumb is named {string}, and no navigation is named {string}',
	async ({ page }, name: string, other: string) => {
		const names = [m.breadcrumb({}, { locale: 'en' }), m.breadcrumb({}, { locale: 'sv-se' })];
		expect(names).toContain(name);
		expect(names).toContain(other);
		await expect(page.getByRole('navigation', { name, exact: true })).toBeVisible();
		await expect(page.getByRole('navigation', { name: other, exact: true })).toHaveCount(0);
	},
);
