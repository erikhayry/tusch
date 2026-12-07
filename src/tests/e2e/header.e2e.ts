import { expect, type Locator } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { locales, localizeHref } from '#lib/paraglide/runtime.js';
import { createComic } from './createdComic';
import { gotoHydrated } from './gotoHydrated';
import { activate, tabTo } from './keyboard';
import { PATHS, PLAIN_VIEWS, test } from './views';
import { HeaderPage } from './utils/headerPage';

const WIDE = { width: 1024, height: 768 };
const NARROW = { width: 320, height: 640 };
const [ENGLISH, SWEDISH] = locales;

async function expectCurrent(link: Locator, current: boolean) {
	if (current) {
		await expect(link).toHaveAttribute('aria-current', 'page');
	} else {
		await expect(link).not.toHaveAttribute('aria-current');
	}
}

test.describe('every view has a header with the wordmark', { tag: '@REQ-294-1' }, () => {
	// The viewer has its own header instead (REQ-299-1).
	for (const name of PLAIN_VIEWS.filter((name) => name !== 'view')) {
		test(name, async ({ openView }) => {
			const page = await openView(name);
			const header = new HeaderPage(page);

			await expect(header.banner).toHaveCount(1);
			await expect(page.locator('main').getByRole('banner')).toHaveCount(0);
			const wordmark = header.bannerLink(m.tusch());
			await expect(wordmark).toHaveAttribute('href', '/');

			await activate(page, wordmark);
			await expect(page).toHaveURL((u) => u.pathname === '/');
		});
	}
});

test.describe('wide screens: main navigation', { tag: '@REQ-294-2' }, () => {
	test.use({ viewport: WIDE });

	for (const [view, url, current] of [
		['landing', PATHS.landing, 'comics'],
		['settings', PATHS.settings, 'settings'],
	] as const) {
		test(`marks the current page on ${view}`, async ({ page }) => {
			const header = new HeaderPage(page);
			await gotoHydrated(page, url);
			const nav = header.mainNav();
			const comics = nav.getByRole('link', { name: m.comics() });
			const settings = nav.getByRole('link', { name: m.settings() });

			await expect(comics).toHaveAttribute('href', '/');
			await expect(settings).toHaveAttribute('href', '/settings');
			await expectCurrent(comics, current === 'comics');
			await expectCurrent(settings, current === 'settings');
		});
	}

	test('Create New Comic opens the create view from the landing page', async ({ page }) => {
		const header = new HeaderPage(page);
		await gotoHydrated(page, PATHS.landing);

		await activate(page, header.bannerLink(m.createNewComic()));

		await expect(page).toHaveURL((u) => u.pathname === PATHS.create);
	});
});

test.describe('wide screens: language links', { tag: '@REQ-294-3' }, () => {
	test.use({ viewport: WIDE });

	test('switch the page between English and Swedish', async ({ page }) => {
		const header = new HeaderPage(page);
		await gotoHydrated(page, PATHS.settings);
		const english = header.languageNav().getByRole('link', { name: m.languageEnglish() });
		const swedish = header.languageNav().getByRole('link', { name: m.languageSwedish() });
		await expect(english).toHaveAttribute('aria-current', 'true');
		await expect(swedish).not.toHaveAttribute('aria-current');

		await activate(page, swedish);

		await expect(page).toHaveURL(
			(u) => u.pathname === localizeHref(PATHS.settings, { locale: SWEDISH }),
		);
		await expect(header.mainNav(SWEDISH)).toBeVisible();
		await expect(
			header.languageNav(SWEDISH).getByRole('link', {
				name: m.languageSwedish({}, { locale: SWEDISH }),
			}),
		).toHaveAttribute('aria-current', 'true');

		await activate(
			page,
			header.languageNav(SWEDISH).getByRole('link', {
				name: m.languageEnglish({}, { locale: SWEDISH }),
			}),
		);

		await expect(page).toHaveURL((u) => u.pathname === PATHS.settings);
		await expect(header.mainNav(ENGLISH)).toBeVisible();
		await expect(english).toHaveAttribute('aria-current', 'true');
	});
});

test.describe('narrow screens: icon links', { tag: '@REQ-294-4' }, () => {
	test.use({ viewport: NARROW });

	test('show the wordmark, the other language and two icon links', async ({ page }) => {
		const header = new HeaderPage(page);
		await gotoHydrated(page, `/comic/${await createComic(page)}`);

		await expect(header.bannerLink(m.tusch())).toBeVisible();
		await expect(header.mainNav()).toBeHidden();
		await expect(header.languageNav()).toBeHidden();
		const other = header.bannerLink(m.languageSwedish());
		await expect(other).toBeVisible();
		await expect(other.locator('abbr')).toHaveText('SV');
		await expect(other).toHaveAttribute('data-sveltekit-reload');
		await expect(header.bannerLink(m.languageEnglish())).toHaveCount(0);
		for (const name of [m.createNewComic(), m.settings()]) {
			const link = header.bannerLink(name);
			await expect(link).toBeVisible();
			await expect(link).toHaveAttribute('aria-label', name);
			await expect(link.locator('[aria-hidden="true"]')).not.toHaveCount(0);
		}
	});

	for (const [name, target] of [
		[m.createNewComic(), PATHS.create],
		[m.settings(), PATHS.settings],
	] as const) {
		test(`${name} is reachable by Tab and leads to its page`, async ({ page }) => {
			const header = new HeaderPage(page);
			await gotoHydrated(page, `/comic/${await createComic(page)}`);
			const link = header.bannerLink(name);

			await tabTo(page, link, 10);
			await page.keyboard.press('Enter');

			await expect(page).toHaveURL((u) => u.pathname === target);
		});
	}
});

test.describe('fonts load from the app origin in every view', { tag: '@REQ-294-5' }, () => {
	for (const name of PLAIN_VIEWS) {
		test(name, async ({ openView }) => {
			const requests: { url: string; type: string }[] = [];
			const page = await openView(name, {
				beforeGoto: (view) => {
					view.on('request', (request) =>
						requests.push({ url: request.url(), type: request.resourceType() }),
					);
				},
			});
			await page.waitForLoadState('networkidle');

			const origin = new URL(page.url()).origin;
			const external = requests.filter(
				({ url }) => !/^(data|blob|about):/.test(url) && new URL(url).origin !== origin,
			);
			expect(external).toEqual([]);
			// The self-hosted Inter faces must actually be fetched, or the test proves nothing.
			expect(requests.filter(({ type }) => type === 'font').length).toBeGreaterThan(0);
		});
	}
});

test.describe('form fields at 320 px', { tag: '@REQ-294-6' }, () => {
	test.use({ viewport: NARROW });

	for (const url of [PATHS.create, PATHS.settings]) {
		// Text fields only: selects are shadcn-svelte's NativeSelect, 14 px (#451).
		test(`${url} text fields use at least 16px`, async ({ page }) => {
			await gotoHydrated(page, url);

			const sizes = await page.evaluate(() =>
				[
					...document.querySelectorAll<HTMLElement>(
						'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=submit]), textarea',
					),
				].map((el) => ({
					field: el.outerHTML.slice(0, 60),
					size: parseFloat(getComputedStyle(el).fontSize),
				})),
			);
			expect(sizes.length).toBeGreaterThan(0);
			expect(sizes.filter(({ size }) => size < 16)).toEqual([]);
		});
	}
});
