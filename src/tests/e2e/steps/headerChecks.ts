import { m } from '#lib/paraglide/messages.js';
import { localizeHref } from '#lib/paraglide/runtime.js';
import { expect, test } from '@playwright/test';
import { Then, When } from '../bdd';
import { activate } from '../keyboard';
import { HeaderPage } from '../utils/headerPage';
import { PATHS, PLAIN_VIEWS } from '../views';

/** What opening one more view may take: a comic view's comic is made the first time. */
const PER_VIEW = 10_000;

// The viewers (every style's) have their own header instead (REQ-299-1).
const VIEWER = ['view', 'view-noir', 'viewer-strip'];

When(
	/^I open each view( but the viewer)?$/,
	async ({ openView, ctx }, butViewer: string | undefined) => {
		const names = PLAIN_VIEWS.filter((name) => !butViewer || !VIEWER.includes(name));
		test.info().setTimeout(test.info().timeout + names.length * PER_VIEW);
		ctx.views = [];
		for (const name of names) {
			const requests: { url: string; type: string }[] = [];
			const page = await openView(name, {
				beforeGoto: (view) => {
					view.on('request', (request) =>
						requests.push({ url: request.url(), type: request.resourceType() }),
					);
				},
			});
			ctx.views.push({ name, page, requests });
		}
	},
);

Then(
	'each has one header, outside its main content, whose {string} link takes me to my library',
	async ({ ctx }, wordmark: string) => {
		expect(wordmark).toBe(m.tusch());
		expect(ctx.views?.length).toBeGreaterThan(0);
		for (const { name, page } of ctx.views ?? []) {
			const header = new HeaderPage(page);
			await expect(header.banner, name).toHaveCount(1);
			await expect(page.locator('main').getByRole('banner'), name).toHaveCount(0);
			const link = header.bannerLink(wordmark);
			await expect(link, name).toHaveAttribute('href', '/');
			// The views are open side by side; only the front one takes key presses for sure.
			await page.bringToFront();
			await activate(page, link);
			await expect(page, name).toHaveURL((url) => url.pathname === '/');
		}
	},
);

Then(
	/^the header's navigation links "([^"]*)" and "([^"]*)", marking "(Comics|Settings)" as the current page(, and its "Create New Comic" link opens the create page)?$/,
	async (
		{ page },
		comics: string,
		settings: string,
		current: string,
		create: string | undefined,
	) => {
		expect([comics, settings]).toEqual([m.comics(), m.settings()]);
		const header = new HeaderPage(page);
		const nav = header.mainNav();
		for (const [name, href] of [
			[comics, '/'],
			[settings, '/settings'],
		] as const) {
			const link = nav.getByRole('link', { name });
			await expect(link).toHaveAttribute('href', href);
			if (name === current) {
				await expect(link).toHaveAttribute('aria-current', 'page');
			} else {
				await expect(link).not.toHaveAttribute('aria-current');
			}
		}
		if (create) {
			await activate(page, header.bannerLink(m.createNewComic()));
			await expect(page).toHaveURL((url) => url.pathname === PATHS.create);
		}
	},
);

Then(
	/^the language menu shows "([^"]*)", with "([^"]*)" chosen$/,
	async ({ page }, abbreviation: string, chosen: string) => {
		const header = new HeaderPage(page);
		await expect(header.languageButton()).toContainText(abbreviation);
		expect(chosen).toBe(m.languageEnglish());
		await activate(page, header.languageButton());
		await expect(header.languageChoice(m.languageEnglish())).toHaveAttribute(
			'aria-checked',
			'true',
		);
		await expect(header.languageChoice(m.languageSwedish())).toHaveAttribute(
			'aria-checked',
			'false',
		);
		await page.keyboard.press('Escape');
		await expect(header.languageChoice(m.languageEnglish())).toHaveCount(0);
	},
);

Then(
	/^Settings is in (Swedish|English) and the language menu shows "([^"]*)"$/,
	async ({ page }, language: string, abbreviation: string) => {
		const locale = language === 'Swedish' ? 'sv-se' : 'en';
		await expect(page).toHaveURL(
			(url) => url.pathname === localizeHref(PATHS.settings, { locale }),
		);
		await expect(new HeaderPage(page).languageButton(locale)).toContainText(abbreviation);
	},
);

Then(
	'no view asked another host for anything, and each fetched its fonts from the app',
	async ({ ctx }) => {
		expect(ctx.views?.length).toBeGreaterThan(0);
		for (const { name, page, requests } of ctx.views ?? []) {
			await page.waitForLoadState('networkidle');
			const origin = new URL(page.url()).origin;
			const external = requests.filter(
				({ url }) => !/^(data|blob|about):/.test(url) && new URL(url).origin !== origin,
			);
			expect(external, name).toEqual([]);
			// The self-hosted Inter faces must actually be fetched, or the check proves nothing.
			expect(requests.filter(({ type }) => type === 'font').length, name).toBeGreaterThan(0);
		}
	},
);

Then('every text field on it is at least 16 px', async ({ page }) => {
	const sizes = await page.evaluate(() =>
		[
			...document.querySelectorAll<HTMLElement>(
				// Not Bits UI's aria-hidden input behind a radio group: it is never shown (#456).
				'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=submit]):not([aria-hidden="true"]), textarea',
			),
		].map((el) => ({
			field: el.outerHTML.slice(0, 60),
			size: parseFloat(getComputedStyle(el).fontSize),
		})),
	);
	// Text fields only: selects are shadcn-svelte's NativeSelect, 14 px (#451).
	expect(sizes.length).toBeGreaterThan(0);
	expect(sizes.filter(({ size }) => size < 16)).toEqual([]);
});
