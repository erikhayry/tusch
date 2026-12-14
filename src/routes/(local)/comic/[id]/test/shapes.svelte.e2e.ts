import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { createCompleteComic } from '../../../../../tests/e2e/createdComic';
import { characterSection, ComicPage } from './utils/comicPage';

/** The main shapes of a comic a user makes, as the seeded examples had them (REQ-010). */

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

			// One thumbnail per panel, named after the panel it comes from (#472).
			const entries = characterSection(page, character.name)
				.getByRole('list', { name: m.characterPanels({ name: character.name }) })
				.getByRole('listitem');
			await expect(entries).toHaveCount(panels.length);
			for (const panel of panels) {
				const number = comic.panels.indexOf(panel) + 1;
				const title = panel.editorialTitle;
				await expect(
					entries.getByLabel(m.characterHeadAlt({ name: character.name, number, title }), {
						exact: true,
					}),
				).toHaveCount(1);
			}
		}
	},
);
