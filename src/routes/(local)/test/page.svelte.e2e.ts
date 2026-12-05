import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { createComicWithoutImages } from '../../../tests/e2e/createdComic';
import { activate } from '../../../tests/e2e/keyboard';
import { LandingPage } from './utils/landingPage';

test('navigates to create', { tag: ['@REQ-001', '@REQ-295-3'] }, async ({ page }) => {
	const landingPage = await new LandingPage(page).goto();

	await activate(page, landingPage.createTile);

	await expect(page.getByRole('heading', { name: m.createNewComic() })).toBeVisible();
});

test('navigates to comic', { tag: ['@REQ-001', '@REQ-235-1'] }, async ({ page }) => {
	const comic = await createComicWithoutImages(page);
	const landingPage = await new LandingPage(page).goto();

	await activate(page, landingPage.readLink(comic.title));

	await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}/view$`));
});

test('redirects to create once every comic is deleted', { tag: '@REQ-003' }, async ({ page }) => {
	const landingPage = await new LandingPage(page).goto();

	await landingPage.deleteAllComics();

	await expect(page).toHaveURL(/\/comic\/create$/);
	await expect(page.getByRole('heading', { name: m.createNewComic() })).toBeVisible();
});
