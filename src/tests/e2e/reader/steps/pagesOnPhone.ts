// A page in its layout on a portrait screen, in the Reader and the downloaded file (#1029).
import { expect } from '@playwright/test';
import { Given, Then } from '../../bdd';
import { comicOf, stored } from '../../panelImages';
import { storeComics } from '../../storage';
import { type Box, boxOf, expectInside, ReaderPage } from '../pages/readerPage';

/** The panels in each row of a layout, by number, on a page that holds the first ones. */
const ROWS: Record<string, ReadonlyArray<ReadonlyArray<number>>> = {
	'2 stacked': [[1], [2]],
	'2 side by side': [[1, 2]],
	'1 big and 2 small': [[1], [2, 3]],
	'4 in a grid': [
		[1, 2],
		[3, 4],
	],
};

Given("panel 1's first caption is {int} characters long", async ({ page, ctx }, length: number) => {
	const comic = await stored(page, ctx);
	const text = 'The march goes on. '.repeat(length).slice(0, length).trimEnd();
	const panels = comic.panels.map((panel, index) =>
		index === 0 ? { ...panel, captions: [text, ...panel.captions.slice(1)] } : panel,
	);
	await storeComics(page, [{ ...comic, panels }]);
});

Then(
	'page 1 shows its panels as {string}, as wide as the reader and no taller than the screen',
	async ({ page, ctx }, layout: string) => {
		const reader = new ReaderPage(page, comicOf(ctx));
		const content = await reader.main.evaluate((main) => {
			const { paddingLeft, paddingRight } = getComputedStyle(main);
			const box = main.getBoundingClientRect();
			return {
				left: box.left + parseFloat(paddingLeft),
				right: box.right - parseFloat(paddingRight),
			};
		});
		// Measured without scrolling, so all the boxes are in the same coordinates.
		await expect(reader.panelFrame(1)).toBeVisible();
		const boxes: Box[] = [];
		let bottom = -Infinity;
		for (const row of ROWS[layout]!) {
			const cells = await Promise.all(row.map((number) => boxOf(reader.panelFrame(number))));
			// A row is as wide as the reader, its cells beside each other and equally tall.
			expect(cells[0]!.x).toBeCloseTo(content.left, 0);
			expect(cells.at(-1)!.x + cells.at(-1)!.width).toBeCloseTo(content.right, 0);
			for (const [index, cell] of cells.entries()) {
				expect(cell.y).toBeCloseTo(cells[0]!.y, 0);
				expect(cell.height).toBeCloseTo(cells[0]!.height, 0);
				expect(cell.width).toBeCloseTo(cells[0]!.width, 0);
				expect(cell.x).toBeGreaterThanOrEqual(
					index === 0 ? 0 : cells[index - 1]!.x + cells[index - 1]!.width,
				);
			}
			// Under the row before it.
			expect(cells[0]!.y).toBeGreaterThan(bottom);
			bottom = cells[0]!.y + cells[0]!.height;
			boxes.push(...cells);
		}
		expect(bottom - boxes[0]!.y).toBeLessThanOrEqual(page.viewportSize()!.height);
	},
);

Then(
	'every caption and speech bubble on it is whole, inside its own panel',
	async ({ page, ctx }) => {
		const reader = new ReaderPage(page, comicOf(ctx));
		const comic = ctx.comic!;
		const onPage = comic.pages![0]!.slots.length;
		for (let number = 1; number <= onPage; number++) {
			const frame = await boxOf(reader.panelFrame(number));
			const items = await reader.panelSection(number).getByRole('listitem').all();
			const { captions, dialogue } = comic.panels[number - 1]!;
			expect(items).toHaveLength(captions.length + dialogue.length);
			let above = -Infinity;
			for (const item of items) {
				const box = await boxOf(item);
				expectInside(box, frame);
				// None lies over the one before it.
				expect(box.y).toBeGreaterThanOrEqual(above - 1);
				above = box.y + box.height;
			}
		}
	},
);
