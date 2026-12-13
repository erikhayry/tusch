import { expect, test, type Page } from '@playwright/test';
import { rawComic } from '../../../../../tests/e2e/rawComic';
import { createComicWithoutImages } from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../tests/e2e/keyboard';
import { ComicPage } from './utils/comicPage';
import { confirmDeletion } from '../../../../../tests/e2e/confirm';

test('has expected title', { tag: '@REQ-010' }, async ({ page }) => {
	const comicPage = await new ComicPage(page, await createComicWithoutImages(page)).goto();

	await expect(comicPage.heading).toBeVisible();
});

test('opens panel view', { tag: '@REQ-010' }, async ({ page }) => {
	const comic = await createComicWithoutImages(page);
	const comicPage = await new ComicPage(page, comic).goto();

	await activate(page, comicPage.link);

	await page.waitForURL(`**/comic/${comic.id}/${comic.panels[0].id}`);
});

/** A made comic's cover has both variants; "Delete Cover" is offered for one (REQ-280-1). */
async function openWithPortraitCover(page: Page) {
	const comicPage = await new ComicPage(
		page,
		await createComicWithoutImages(page, { imageFormat: 'both' }),
	).goto();
	await activate(page, comicPage.removeLandscapeCoverButton);
	await confirmDeletion(page);
	await expect(comicPage.initialCoverImage).toHaveCount(1);
	return comicPage;
}

test('delete cover', { tag: '@REQ-012' }, async ({ page }) => {
	const comicPage = await openWithPortraitCover(page);

	await activate(page, comicPage.deleteCoverButton);
	await confirmDeletion(page);

	await expect(comicPage.initialCoverImage).toHaveCount(0);
});

test('create cover', { tag: '@REQ-011' }, async ({ page }) => {
	const comicPage = await openWithPortraitCover(page);

	await activate(page, comicPage.deleteCoverButton);
	await confirmDeletion(page);
	await expect(comicPage.newCoverImage).toHaveCount(0);
	await activate(page, comicPage.addCoverButton);

	// Both variants of the format are made, so the cover shows two images.
	await expect(comicPage.newCoverImage).toHaveCount(2);
});

test('delete panel', { tag: '@REQ-013' }, async ({ page }) => {
	const comicPage = await new ComicPage(page, await createComicWithoutImages(page)).goto();

	await expect(comicPage.listItems).toHaveCount(comicPage.initialNumberOfListItems);

	await activate(page, comicPage.deletePanelButton);
	await confirmDeletion(page);

	await expect(comicPage.listItems).toHaveCount(comicPage.initialNumberOfListItems - 1);
});

test('shows the stored comic as JSON in the raw view', { tag: '@REQ-027' }, async ({ page }) => {
	const comic = await createComicWithoutImages(page);
	await gotoHydrated(page, `/comic/${comic.id}/raw`);

	expect(await rawComic(page)).toMatchObject({ id: comic.id, title: comic.title });
});
