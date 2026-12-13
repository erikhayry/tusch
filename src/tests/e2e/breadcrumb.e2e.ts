import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { createComic, storedComic } from './createdComic';
import { localizeHref } from '#lib/paraglide/runtime.js';
import { gotoHydrated } from './gotoHydrated';
import { activate } from './keyboard';
import { test, type ViewName } from './views';

const EMPTY_TITLE_URL = 'https://example.com/article/mock-error:empty-title';

const breadcrumb = (page: Page) => page.getByRole('navigation', { name: m.breadcrumb() });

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

/** A created comic and its second panel's page, as a user reaches it. */
async function openSecondPanel(page: Page, url?: string) {
	const comicId = await createComic(page, url);
	const comic = await storedComic(page, comicId);
	await gotoHydrated(page, `/comic/${comicId}/${comic.panels[1].id}`);
	return { comicId, title: comic.title };
}

test.describe('breadcrumb', () => {
	test.describe('at 48em or wider', () => {
		test.use({ viewport: { width: 1280, height: 800 } });

		test(
			'the nav is named in English and in Swedish, and the names differ',
			{ tag: '@REQ-342-1' },
			async ({ page }) => {
				const english = m.breadcrumb({}, { locale: 'en' });
				const swedish = m.breadcrumb({}, { locale: 'sv-se' });
				expect(english).not.toBe(swedish);
				// Paraglide returns the bare key for a locale that lacks the message.
				expect(english).not.toBe('breadcrumb');

				const comicId = await createComic(page);
				await expect(page.getByRole('navigation', { name: english, exact: true })).toBeVisible();

				await gotoHydrated(page, localizeHref(`/comic/${comicId}`, { locale: 'sv-se' }));
				await expect(page.getByRole('navigation', { name: swedish, exact: true })).toBeVisible();
				await expect(page.getByRole('navigation', { name: english, exact: true })).toHaveCount(0);
			},
		);
	});

	test(
		'the overview lists Comics and the title as the current page',
		{ tag: ['@REQ-311-1', '@REQ-035'] },
		async ({ page }) => {
			const comicId = await createComic(page);
			const { title } = await storedComic(page, comicId);
			const nav = breadcrumb(page);

			await expect(nav).toBeVisible();
			await expect(nav.getByRole('listitem')).toHaveCount(2);
			await expect(nav.getByRole('link', { name: m.comics() })).toHaveAttribute('href', '/');
			await expectCurrentCrumb(nav, title);
			await expect(nav.locator('a[href]')).toHaveCount(1);
			// shadcn-svelte's separator: a chevron icon in an aria-hidden list item (#453).
			await expect(nav.locator('li[aria-hidden="true"] svg')).toHaveCount(1);
		},
	);

	test(
		'the panel page lists Comics, the title link and Panel 2 as the current page',
		{ tag: ['@REQ-311-1', '@REQ-035'] },
		async ({ page }) => {
			const { comicId, title } = await openSecondPanel(page);
			const nav = breadcrumb(page);

			await expect(nav.getByRole('listitem')).toHaveCount(3);
			await expect(nav.getByRole('link', { name: m.comics() })).toHaveAttribute('href', '/');
			await expect(nav.getByRole('link', { name: title, exact: true })).toHaveAttribute(
				'href',
				`/comic/${comicId}`,
			);
			await expectCurrentCrumb(nav, m.panel({ number: 2 }));
		},
	);

	test(
		'the title link opens the comic overview from the keyboard',
		{ tag: '@REQ-311-1' },
		async ({ page }) => {
			const { comicId, title } = await openSecondPanel(page);

			await activate(page, breadcrumb(page).getByRole('link', { name: title, exact: true }));
			await expect(page).toHaveURL((url) => url.pathname === `/comic/${comicId}`);
		},
	);

	test.describe('at 320 px', () => {
		test.use({ viewport: { width: 320, height: 640 } });

		test(
			'the breadcrumb sits under the wordmark row without horizontal scroll',
			{ tag: ['@REQ-311-1', '@REQ-040'] },
			async ({ page }) => {
				// The panel page hides it below 48em (REQ-323-1), so use the overview.
				await createComic(page);
				const nav = breadcrumb(page);
				await expect(nav).toBeVisible();

				const wordmark = await page
					.getByRole('banner')
					.getByRole('link', { name: m.tusch() })
					.boundingBox();
				const crumbs = await nav.boundingBox();
				expect(crumbs!.y).toBeGreaterThanOrEqual(wordmark!.y + wordmark!.height);
				const { scrollWidth, clientWidth } = await page.evaluate(() => ({
					scrollWidth: document.documentElement.scrollWidth,
					clientWidth: document.documentElement.clientWidth,
				}));
				expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
			},
		);
	});

	test(
		'a very long title takes one line and keeps its full accessible name',
		{ tag: ['@REQ-311-2', '@REQ-040'] },
		async ({ page }) => {
			const comicId = await createComic(page);
			const longTitle = `A very long comic title ${'that keeps going '.repeat(12)}`.trim();
			// The mock returns a short title, so store a long one as a real comic could have.
			await page.evaluate(
				([id, title]) => {
					const db = JSON.parse(localStorage.getItem('comics_db') ?? '{}');
					db.comics.find((comic: { id: string }) => comic.id === id).title = title;
					localStorage.setItem('comics_db', JSON.stringify(db));
				},
				[comicId, longTitle],
			);
			const comic = await storedComic(page, comicId);
			await gotoHydrated(page, `/comic/${comicId}/${comic.panels[1].id}`);

			const nav = breadcrumb(page);
			await expect(nav.getByRole('link', { name: longTitle, exact: true })).toBeVisible();
			const lineHeight = await nav.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
			const height = (await nav.boundingBox())!.height;
			expect(height).toBeLessThan(lineHeight * 2);
			const { scrollWidth, clientWidth } = await page.evaluate(() => ({
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			}));
			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		},
	);

	test(
		'an empty title shows "Untitled comic"',
		{ tag: ['@REQ-311-2', '@REQ-035'] },
		async ({ page }) => {
			const comicId = await createComic(page, EMPTY_TITLE_URL);
			expect((await storedComic(page, comicId)).title).toBe('');

			await expect(breadcrumb(page).getByRole('listitem').last()).toHaveText(m.untitledComic());
		},
	);

	test.describe('other views', { tag: '@REQ-311-3' }, () => {
		for (const [name, view] of [
			['landing', 'landing'],
			['create', 'create'],
			['settings', 'settings'],
			['viewer', 'view'],
			['not found', 'not-found'],
		] as const satisfies readonly (readonly [string, ViewName])[]) {
			test(`${name} has no breadcrumb`, async ({ openView }) => {
				const page = await openView(view);

				await expect(page.getByRole('banner').first()).toBeVisible();
				await expect(breadcrumb(page)).toHaveCount(0);
			});
		}
	});

	test('the panel page has no "Back to Comic" link', { tag: '@REQ-311-4' }, async ({ page }) => {
		await openSecondPanel(page);

		await expect(page.getByRole('link', { name: m.backToComic() })).toHaveCount(0);
	});
});
