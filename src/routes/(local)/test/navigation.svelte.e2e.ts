import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { createComic as createComicThroughUi, storedComic } from '../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../tests/e2e/gotoHydrated';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

/** Create a comic through the UI (mock AI) and return it as stored locally. */
async function createComic(page: Page) {
	return storedComic(page, await createComicThroughUi(page));
}

test.describe('direct navigation', () => {
	test('opens an existing comic', { tag: '@REQ-023' }, async ({ page }) => {
		const created = await createComic(page);

		await gotoHydrated(page, `/comic/${created.id}`);

		await expect(
			page.getByRole('heading', { name: created.title, level: 1, exact: true }),
		).toBeVisible();
	});

	test('shows not found for a missing comic', { tag: '@REQ-024' }, async ({ page }) => {
		await gotoHydrated(page, `/comic/${MISSING_ID}`);

		await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
		await expect(page.getByText('Comic not found')).toBeVisible();
	});

	test('shows not found for a missing panel', { tag: '@REQ-024' }, async ({ page }) => {
		const created = await createComic(page);

		await gotoHydrated(page, `/comic/${created.id}/${MISSING_ID}`);

		await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
		await expect(page.getByText('Panel not found')).toBeVisible();
	});

	test(
		'shows not found for a panel that belongs to another comic',
		{ tag: '@REQ-024' },
		async ({ page }) => {
			const created = await createComic(page);
			const other = await createComic(page);

			await gotoHydrated(page, `/comic/${created.id}/${other.panels[0].id}`);

			await expect(page.getByText('Panel not found')).toBeVisible();
		},
	);

	test(
		'reloads a newly created comic and opens its panels directly',
		{ tag: ['@REQ-022', '@REQ-023'] },
		async ({ page }) => {
			const created = await createComic(page);

			await page.reload();
			await expect(
				page.getByRole('heading', { name: created.title, level: 1, exact: true }),
			).toBeVisible();

			// Previously server-rendered: a locally created panel 404'd on direct load.
			await gotoHydrated(page, `/comic/${created.id}/${created.panels[0].id}`);
			await expect(
				page.getByRole('heading', { name: m.panel({ number: 1 }), level: 1 }),
			).toBeVisible();
		},
	);
});
