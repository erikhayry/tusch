import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { Then, When } from '../../../../../../tests/e2e/bdd';
import { STYLE_CARDS } from '../../../../../../tests/e2e/comicStyles';
import { CreatePage } from '../utils/createPage';

const CARD_COUNT = STYLE_CARDS().length;
const TOLERANCE = 1.5;

When(
	'I open the "Create New Comic" page on a {int} px wide screen, then on a {int} px wide screen',
	async ({ page, ctx }, first: number, second: number) => {
		ctx.styleGrids = [];
		for (const width of [first, second]) {
			await page.setViewportSize({ width, height: 800 });
			await new CreatePage(page).goto();
			const cards = page.getByRole('group', { name: m.comicStyles() }).locator('label');
			await expect(cards).toHaveCount(CARD_COUNT);
			ctx.styleGrids.push(
				await cards.evaluateAll((els) => {
					const parent = els[0].parentElement?.getBoundingClientRect();
					return {
						container: { x: parent?.x ?? 0, right: parent?.right ?? 0 },
						cards: els.map((el) => {
							const { x, right, y, width } = el.getBoundingClientRect();
							return { x, right, y: Math.round(y), width };
						}),
					};
				}),
			);
		}
	},
);

Then(
	'the eleven comic styles are shown one per row, in order, each as wide as the form',
	async ({ ctx }) => {
		expect(ctx.styleGrids).toHaveLength(2);
		for (const { cards, container } of ctx.styleGrids ?? []) {
			expect(cards).toHaveLength(CARD_COUNT);
			for (const [index, card] of cards.entries()) {
				expect(Math.abs(card.x - container.x)).toBeLessThan(TOLERANCE);
				expect(Math.abs(card.right - container.right)).toBeLessThan(TOLERANCE);
				if (index > 0) {
					expect(card.y).toBeGreaterThan(cards[index - 1].y);
				}
			}
		}
	},
);

Then(
	"the eleven comic styles are shown in rows of 3, 3, 3 and 2, each row filling the form's width",
	async ({ ctx }) => {
		expect(ctx.styleGrids).toHaveLength(2);
		for (const { cards, container } of ctx.styleGrids ?? []) {
			const rows = [...new Set(cards.map(({ y }) => y))].map((y) =>
				cards.filter((card) => card.y === y),
			);
			expect(rows.map((row) => row.length)).toEqual([3, 3, 3, 2]);
			expect(rows.flat()).toEqual(cards);
			for (const [index, row] of rows.entries()) {
				expect(Math.abs(row[0].x - container.x)).toBeLessThan(TOLERANCE);
				// Only a full row reaches the right edge; the last, short row leaves a column empty.
				if (row.length === 3) {
					expect(Math.abs(row[2].right - container.right)).toBeLessThan(TOLERANCE);
				}
				if (index > 0) {
					expect(row[0].y).toBeGreaterThan(rows[index - 1][0].y);
				}
			}
		}
	},
);
