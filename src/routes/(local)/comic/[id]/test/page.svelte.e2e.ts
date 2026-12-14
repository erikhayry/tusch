import { expect, test } from '@playwright/test';
import { rawComic } from '../../../../../tests/e2e/rawComic';
import { createComicWithoutImages } from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';

test('shows the stored comic as JSON in the raw view', { tag: '@REQ-027' }, async ({ page }) => {
	const comic = await createComicWithoutImages(page);
	await gotoHydrated(page, `/comic/${comic.id}/raw`);

	expect(await rawComic(page)).toMatchObject({ id: comic.id, title: comic.title });
});
