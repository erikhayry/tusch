import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import {
	createComicWithoutImages,
	createCompleteComic,
} from '../../../../../tests/e2e/createdComic';
import { deleteCover } from '../../../../../tests/e2e/cover';
import { ComicPage } from './utils/comicPage';

/** The main shapes of a comic a user makes, as the seeded examples had them (REQ-010). */

test(
	'a complete comic shows its cover and every panel with its image',
	{ tag: '@REQ-010' },
	async ({ page }) => {
		const comic = await createCompleteComic(page);
		const comicPage = await new ComicPage(page, comic).goto();

		expect(comic.cover).toBeDefined();
		await expect(comicPage.initialCoverImage.first()).toBeVisible();
		await expect(comicPage.listItems).toHaveCount(comic.panels.length);
		for (const panel of comic.panels) {
			expect(panel.image).toBeDefined();
			const thumbnail = comicPage.listItems.getByRole('img', { name: panel.editorialTitle });
			await expect(thumbnail).toBeVisible();
			await expect
				.poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth))
				.toBeGreaterThan(0);
		}
	},
);

test(
	'a complete comic lists the panels each character appears in',
	{ tag: '@REQ-014' },
	async ({ page }) => {
		const comic = await createCompleteComic(page);
		await new ComicPage(page, comic).goto();
		expect(comic.characters.length).toBeGreaterThan(1);

		for (const character of comic.characters) {
			const panels = comic.panels.filter((panel) =>
				panel.image?.portrait?.characters?.some(({ id }) => id === character.id),
			);
			expect(panels.length).toBeGreaterThan(0);

			const entries = page
				.getByRole('heading', { name: character.name })
				.locator('xpath=following-sibling::ul[1]')
				.getByRole('listitem');
			await expect(entries).toHaveCount(panels.length);
			for (const panel of panels) {
				await expect(entries.filter({ hasText: panel.editorialTitle })).toHaveCount(1);
			}
		}
	},
);

test(
	'a comic without a cover or panel images renders and lists every panel',
	{ tag: '@REQ-010' },
	async ({ page }) => {
		const comic = await createComicWithoutImages(page);
		// The comic page is open after making it.
		await deleteCover(page);
		await expect(page.getByRole('button', { name: m.addCover() })).toBeVisible();
		const comicPage = await new ComicPage(page, comic).goto();

		await expect(comicPage.heading).toBeVisible();
		await expect(page.getByRole('button', { name: m.addCover() })).toBeVisible();
		await expect(page.getByRole('button', { name: m.deleteCover() })).toBeHidden();
		await expect(comicPage.listItems).toHaveCount(comic.panels.length);
		await expect(page.getByRole('img')).toHaveCount(0);
	},
);

test('a one-panel comic lists exactly one panel', { tag: '@REQ-010' }, async ({ page }) => {
	const comicPage = await new ComicPage(
		page,
		await createComicWithoutImages(page, { panels: 1 }),
	).goto();

	await expect(comicPage.heading).toBeVisible();
	await expect(comicPage.listItems).toHaveCount(1);
	// A new comic's cover has both variants (REQ-280-1).
	await expect(comicPage.initialCoverImage).toHaveCount(2);
});
