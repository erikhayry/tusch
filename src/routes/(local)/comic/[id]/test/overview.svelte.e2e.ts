import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import {
	ARTICLE_URL,
	createComic,
	createCompleteComic,
} from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';
import { imageFormatGroup } from '../../../../../tests/e2e/imageFormat';
import { activate, tabTo } from '../../../../../tests/e2e/keyboard';
import { owningCard, precedes, panelStrip } from './utils/overview';
import { confirmDeletion } from '../../../../../tests/e2e/confirm';

const NARROW = { width: 320, height: 640 };

test.describe('comic overview headings', () => {
	test(
		'Back comes before the h1, View comic after it, both before the first h2',
		{ tag: '@REQ-87-1' },
		async ({ page }) => {
			const comicId = await createComic(page);
			await gotoHydrated(page, `/comic/${comicId}`);

			const back = page.getByRole('link', { name: m.back(), exact: true });
			const view = page.getByRole('link', { name: m.viewComic(), exact: true });
			const h1 = page.getByRole('heading', { level: 1 });
			const firstH2 = page.getByRole('heading', { level: 2 }).first();
			await expect(back).toHaveAttribute('href', '/');

			expect(await precedes(back, h1)).toBe(true);
			expect(await precedes(h1, view)).toBe(true);
			expect(await precedes(view, firstH2)).toBe(true);
		},
	);

	test(
		'the cover forms sit in the Cover card and the image format in Comic settings',
		{ tag: ['@REQ-012', '@REQ-280-1', '@REQ-103-1'] },
		async ({ page }) => {
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			const expectInCoverCard = async (names: string[]) => {
				for (const name of names) {
					expect(await owningCard(button(name))).toBe(m.cover());
					// WCAG 2.5.3: the visible text is part of the accessible name, and starts it.
					const visible = (await button(name).innerText()).trim();
					expect(visible).not.toBe('');
					await expect(button(name)).toHaveAccessibleName(new RegExp(`^${visible}`, 'i'));
				}
			};
			// A comic in "Portrait and landscape" has a cover with both variants: a remove button for each.
			const comicId = await createComic(page, ARTICLE_URL, { imageFormat: 'both' });
			await gotoHydrated(page, `/comic/${comicId}`);
			await expectInCoverCard([m.removePortraitCover(), m.removeLandscapeCover()]);

			// With one variant left it offers "Delete Cover", and without a cover "Add Cover".
			await activate(page, button(m.removeLandscapeCover()));
			await confirmDeletion(page);
			await expectInCoverCard([m.deleteCover()]);
			await activate(page, button(m.deleteCover()));
			await confirmDeletion(page);
			const add = page.getByRole('button', { name: m.addCover(), exact: true });
			expect(await owningCard(add)).toBe(m.cover());
			const format = imageFormatGroup(page);
			expect(await owningCard(format)).toBe(m.comicSettings());
		},
	);
});

test.describe('comic overview meta', () => {});

test.describe('comic overview panel strip', () => {
	test.describe('at 320 px', () => {
		test.use({ viewport: NARROW });

		test(
			'only the strip scrolls sideways and every panel link is reachable with a focus ring',
			{ tag: ['@REQ-040', '@REQ-037', '@REQ-038', '@REQ-010'] },
			async ({ page }) => {
				const comic = await createCompleteComic(page);
				await gotoHydrated(page, `/comic/${comic.id}`);
				await page.waitForLoadState('networkidle');

				const document_ = await page.evaluate(() => ({
					scrollWidth: document.documentElement.scrollWidth,
					clientWidth: document.documentElement.clientWidth,
				}));
				expect(document_.scrollWidth).toBeLessThanOrEqual(document_.clientWidth);

				const strip = panelStrip(page);
				const size = await strip.evaluate((el) => ({
					scrollWidth: el.scrollWidth,
					clientWidth: el.clientWidth,
					overflowX: getComputedStyle(el).overflowX,
				}));
				expect(size.scrollWidth).toBeGreaterThan(size.clientWidth);
				expect(['auto', 'scroll']).toContain(size.overflowX);

				for (const { editorialTitle } of comic.panels) {
					const link = strip.getByRole('link', { name: editorialTitle });
					await tabTo(page, link);
					const ring = await link.evaluate((el) => {
						const style = getComputedStyle(el);
						return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
					});
					expect(ring).toBe(true);
				}

				// Only the sideways hint for this width is shown (and read).
				await expect(page.getByText(m.panelStripHintNarrow(), { exact: true })).toBeVisible();
				await expect(page.getByText(m.panelStripHint(), { exact: true })).toBeHidden();
			},
		);
	});
});
