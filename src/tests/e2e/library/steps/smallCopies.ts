// The Library draws blurred small copies of the covers below the screen (#902).
import { expect } from '@playwright/test';
import { Then, When } from '../../bdd';
import { tabTo } from '../../keyboard';
import { expectFullyLoaded, smallCopies } from '../../smallCopies';
import { LibraryPage } from '../pages/libraryPage';

Then('the covers below the screen show blurred small copies', async ({ page }) => {
	const library = new LibraryPage(page);
	await expect(library.tiles).toHaveCount(5);
	const covers = await library.tiles.evaluateAll((tiles) =>
		tiles
			.flatMap((tile) => [...tile.querySelectorAll('img')])
			.map((img) => ({
				below: img.getBoundingClientRect().top > window.innerHeight,
				small: img.hasAttribute('data-small'),
				blurred: getComputedStyle(img).filter.includes('blur'),
			})),
	);
	const below = covers.filter((cover) => cover.below);
	expect(below.length).toBeGreaterThan(0);
	for (const cover of below) {
		expect(cover.small).toBe(true);
		expect(cover.blurred).toBe(true);
	}
});

When('I scroll to the last comic', async ({ page }) => {
	const library = new LibraryPage(page);
	// By keyboard, as every scenario drives the UI: Tab brings what it focuses into view.
	await tabTo(page, library.tiles.last().getByRole('link').first(), 60);
});

Then('its full cover replaces its blurred copy', async ({ page }) => {
	const cover = new LibraryPage(page).tiles.last();
	await expectFullyLoaded(cover);
	await expect(smallCopies(cover)).toHaveCount(0);
});
