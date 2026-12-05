import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { EXAMPLE_COMPLETE as EXAMPLE } from '../../../tests/e2e/examples';
import { gotoHydrated } from '../../../tests/e2e/gotoHydrated';

// The tests here read the seeded examples (REQ-026, REQ-036's bundled images); #326
// rewrites them. The other storage tests are in imageFiles.svelte.e2e.ts.

const PANEL = EXAMPLE.panels[0];
const PANEL_URL = `/comic/${EXAMPLE.id}/${PANEL.id}`;

test(
	'recovers from corrupt stored comics and keeps a copy',
	{ tag: '@REQ-026' },
	async ({ page }) => {
		await page.addInitScript(() => {
			if (sessionStorage.getItem('seeded-corrupt')) {
				return;
			}
			sessionStorage.setItem('seeded-corrupt', '1');
			localStorage.setItem('comics_db', '{not json');
		});

		await gotoHydrated(page, '/');

		await expect(
			page.getByRole('link', { name: m.readComic({ title: EXAMPLE.title }), exact: true }),
		).toBeVisible();
		expect(await page.evaluate(() => localStorage.getItem('comics_db_invalid'))).toBe('{not json');
	},
);

test.describe('missing images', { tag: '@REQ-036' }, () => {
	test('example comics show their bundled images', async ({ page }) => {
		await gotoHydrated(page, PANEL_URL);
		await expect(page.locator(`img[src="${PANEL.image!.portrait!.src}"]`).first()).toBeVisible();
	});
});
