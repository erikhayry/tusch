import { m } from '#lib/paraglide/messages.js';
import { primaryVariant } from '#lib/types/image-variants.ts';
import { expect, test, type Page } from '@playwright/test';
import { createComic, storedComic } from '../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../tests/e2e/gotoHydrated';
import { activate, tabTo, typeInto } from '../../../tests/e2e/keyboard';
import { LandingPage } from './utils/landingPage';
import { confirmDeletion } from '../../../tests/e2e/confirm';

const MISSING_IMAGE = '/missing-image.svg';

/** A comic made through the UI (it gets a cover from the mock gateway), and its title and cover file. */
async function createdComicWithCover(page: Page) {
	const id = await createComic(page);
	const { title, cover } = await storedComic(page, id);
	const coverFile = primaryVariant(cover)?.asset.src;
	if (!coverFile) {
		throw new Error('created comic has no cover');
	}
	return { id, title, coverFile };
}

test.describe('covers on the landing page', () => {
	test(
		'a cover whose file is gone shows the placeholder',
		{ tag: '@REQ-036' },
		async ({ page }) => {
			const { title, coverFile } = await createdComicWithCover(page);
			await page.evaluate(async (name) => {
				const root = await navigator.storage.getDirectory();
				await root.removeEntry(name);
			}, coverFile);

			const landingPage = await new LandingPage(page).goto();

			await expect(landingPage.card(title).locator('img')).toHaveAttribute('src', MISSING_IMAGE);
		},
	);

	test(
		'deletes a comic with the keyboard through an icon-only button outside the links',
		{ tag: '@REQ-002' },
		async ({ page }) => {
			const { title } = await createdComicWithCover(page);
			const landingPage = await new LandingPage(page).goto();
			const card = landingPage.card(title);
			await expect(card.locator('img')).toBeVisible();
			await expect(card.getByRole('link').getByRole('button')).toHaveCount(0);
			// Icon-only: the name comes from aria-label and the button has no visible text.
			const button = landingPage.deleteComicButton(title);
			await expect(button).toHaveAttribute('aria-label', m.deleteComic({ title }));
			await expect(button).toHaveText('');

			await tabTo(page, button);
			await activate(page, button);
			await confirmDeletion(page);

			await expect(card).toBeHidden();
		},
	);

	test.describe('at 320 px', { tag: '@REQ-040' }, () => {
		test.use({ viewport: { width: 320, height: 640 } });

		test("shows the delete button's tooltip without horizontal scroll", async ({ page }) => {
			const { id } = await createdComicWithCover(page);
			// A long title, as a user may give it, makes a name wider than the screen.
			const title = 'A very long comic title that is much wider than a phone screen';
			await gotoHydrated(page, `/comic/${id}`);
			await activate(page, page.getByRole('button', { name: m.editTitle() }));
			await typeInto(page, page.getByRole('textbox', { name: m.titleLabel() }), title);
			await activate(page, page.getByRole('button', { name: m.saveTitle() }));
			await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
			const landingPage = await new LandingPage(page).goto();
			// Focus opens the Tooltip, which names the icon-only button; a long title wraps.
			await tabTo(page, landingPage.deleteComicButton(title));
			const tooltip = page.locator('[data-slot="tooltip-content"]');
			await expect(tooltip).toContainText(m.deleteComic({ title }));
			// Clear of both edges: a tooltip that just touches one overflows with a wider font
			// (Bombadil found it in CI, #458).
			const box = await tooltip.boundingBox();
			expect(box?.x ?? 0).toBeGreaterThan(0);
			expect((box?.x ?? 0) + (box?.width ?? 320)).toBeLessThan(320);
			// Fixed, not absolute: when its button moves past the edge (a panel strip scrolling,
			// a page change), a fixed layer still can't widen the page (Bombadil, #458).
			await expect(page.locator('[data-bits-floating-content-wrapper]')).toHaveCSS(
				'position',
				'fixed',
			);
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
				),
			).toBe(true);
		});

		test('stacks one card per row without horizontal scroll', async ({ page }) => {
			const { title } = await createdComicWithCover(page);
			const landingPage = await new LandingPage(page).goto();
			await expect(landingPage.card(title).locator('img')).toBeVisible();
			const boxes = await landingPage.cards.evaluateAll((items) =>
				items.map((item) => {
					const { x, y } = item.getBoundingClientRect();
					return { x: Math.round(x), y: Math.round(y) };
				}),
			);

			expect(new Set(boxes.map((box) => box.x)).size).toBe(1);
			expect(new Set(boxes.map((box) => box.y)).size).toBe(boxes.length);
			const { scrollWidth, clientWidth } = await page.evaluate(() => ({
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			}));
			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		});
	});
});
