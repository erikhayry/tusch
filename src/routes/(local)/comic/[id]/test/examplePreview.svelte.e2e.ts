import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { EXAMPLE_COMPLETE as EXAMPLE } from '../../../../../tests/e2e/examples';
import { activate } from '../../../../../tests/e2e/keyboard';
import { ComicPage } from './utils/comicPage';

/**
 * REQ-014's crop preview needs a panel image that places a character with no stored crop
 * of it. A comic made through the UI stores the crops with every panel image, so only a
 * seeded example has that today; #326 decides what happens to it with the examples.
 */
test(
	'previews the head crop of each character on an untouched example panel',
	{ tag: '@REQ-014' },
	async ({ page }) => {
		await new ComicPage(page, EXAMPLE).goto();
		expect(EXAMPLE.characters).toHaveLength(2);

		for (const character of EXAMPLE.characters) {
			const panels = EXAMPLE.panels.filter((panel) =>
				panel.image?.portrait?.characters?.some(({ id }) => id === character.id),
			);
			expect(panels.length).toBeGreaterThan(0);

			const entries = page
				.getByRole('heading', { name: character.name })
				.locator('xpath=following-sibling::ul[1]')
				.getByRole('listitem');
			for (const panel of panels) {
				const entry = entries.filter({ hasText: panel.editorialTitle });
				const number = EXAMPLE.panels.indexOf(panel) + 1;
				await activate(
					page,
					entry.getByRole('button', {
						name: m.characterPreviewCrop({ name: character.name, number }),
					}),
				);
				// Example images ship in static/, not OPFS; the preview still reads them.
				await expect(entry.locator('img[src^="blob:"]')).toBeVisible();
			}
		}
	},
);
