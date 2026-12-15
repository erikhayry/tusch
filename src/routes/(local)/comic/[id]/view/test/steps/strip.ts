import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../../tests/e2e/bdd';
import { makeQuickStrip } from '../../../../../../../tests/e2e/quickStrip';
import { LANDSCAPE_VIEWPORT, downloadComic, openOffline } from '../utils/downloadedComic';
import { ViewPage } from '../utils/viewPage';

const PHONE = { width: 320, height: 700 };
/** Boxes whose tops differ by less than this sit in the same row. */
const ROW_TOLERANCE = 4;

type Box = { x: number; y: number; width: number; height: number };

/** A box on the whole page, not the visible part of it (the page may be scrolled). */
const pageBox = (locator: Locator): Promise<Box> =>
	locator.evaluate((element) => {
		const { x, y, width, height } = element.getBoundingClientRect();
		return { x: x + window.scrollX, y: y + window.scrollY, width, height };
	});

const titleOf = (page: Page) => page.getByRole('heading', { level: 1 });

async function panelBoxes(page: Page, comicId: string, count: number): Promise<Box[]> {
	const view = new ViewPage(page, comicId);
	const boxes: Box[] = [];
	for (let number = 1; number <= count; number++) {
		boxes.push(await pageBox(view.panelSection(number)));
	}
	return boxes;
}

const viewportHeight = (page: Page) => page.viewportSize()?.height ?? 0;

/** Distinct row tops, top to bottom. */
function rowTops(boxes: Box[]): number[] {
	const tops: number[] = [];
	for (const { y } of [...boxes].sort((a, b) => a.y - b.y)) {
		if (!tops.some((top) => Math.abs(top - y) < ROW_TOLERANCE)) {
			tops.push(y);
		}
	}
	return tops;
}

/** Each panel starts after the previous one: further down, or in the same row further right. */
function expectReadingOrder(boxes: Box[]) {
	for (let index = 1; index < boxes.length; index++) {
		const [before, after] = [boxes[index - 1], boxes[index]];
		const sameRow = Math.abs(after.y - before.y) < ROW_TOLERANCE;
		expect(sameRow ? after.x > before.x : after.y > before.y, `panel ${index + 1} follows`).toBe(
			true,
		);
	}
}

/** The title is above the first panel, and no cover (about a screen tall) sits between them. */
async function expectTitleAbovePanels(page: Page, comicId: string, count: number) {
	const title = await pageBox(titleOf(page));
	const [first] = await panelBoxes(page, comicId, count);
	expect(title.y + title.height).toBeLessThanOrEqual(first.y + ROW_TOLERANCE);
	expect(first.y - (title.y + title.height)).toBeLessThan(viewportHeight(page) / 2);
}

async function expectOneRow(page: Page, comicId: string, count: number) {
	const boxes = await panelBoxes(page, comicId, count);
	expect(rowTops(boxes)).toHaveLength(1);
	expectReadingOrder(boxes);
}

Given('I made a quick strip from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comic = await makeQuickStrip(page, { url });
});

When('I open the viewer on a wide screen', async ({ page, ctx }) => {
	await page.setViewportSize(LANDSCAPE_VIEWPORT);
	await new ViewPage(page, comicFrom(ctx).id).goto();
});

When('I open the viewer on a 320 px wide phone', async ({ page, ctx }) => {
	await page.setViewportSize(PHONE);
	await new ViewPage(page, comicFrom(ctx).id).goto();
});

Then(
	'the title sits above the panels, with no cover or cover placeholder',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		await expect(titleOf(page)).toHaveText(comic.title);
		await expectTitleAbovePanels(page, comic.id, comic.panels.length);
	},
);

Then(
	'every panel sits side by side in one row, in reading order, each with its captions and dialogue',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		expect(comic.panels.length).toBeGreaterThanOrEqual(3);
		await expectOneRow(page, comic.id, comic.panels.length);
		const view = new ViewPage(page, comic.id);
		for (const [index, { captions, dialogue }] of comic.panels.entries()) {
			const section = view.panelSection(index + 1);
			for (const text of [...captions, ...dialogue.map((line) => line.text)]) {
				await expect(section).toContainText(text);
			}
		}
	},
);

Then(
	"the panels wrap onto more rows, in reading order, and the page doesn't scroll sideways",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		// Still a strip, not a comic that stacks its panels under a cover.
		await expectTitleAbovePanels(page, comic.id, comic.panels.length);
		const boxes = await panelBoxes(page, comic.id, comic.panels.length);
		expect(rowTops(boxes).length).toBeGreaterThan(1);
		expectReadingOrder(boxes);
		const { scrollWidth, clientWidth } = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			clientWidth: document.documentElement.clientWidth,
		}));
		expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
	},
);

Then(
	'the title sits above the panels, and every panel sits side by side in one row on a wide screen',
	async ({ ctx }) => {
		const comic = comicFrom(ctx);
		const reader = ctx.reader;
		expect(reader).toBeDefined();
		if (!reader) {
			return;
		}
		await expectTitleAbovePanels(reader, comic.id, comic.panels.length);
		await expectOneRow(reader, comic.id, comic.panels.length);
	},
);

Then(
	'the title and every panel, side by side in one row, fit on the first page',
	async ({ ctx }) => {
		const comic = comicFrom(ctx);
		const printed = ctx.printed;
		expect(printed).toBeDefined();
		if (!printed) {
			return;
		}
		await expectTitleAbovePanels(printed, comic.id, comic.panels.length);
		await expectOneRow(printed, comic.id, comic.panels.length);
		const pageHeight = viewportHeight(printed);
		const title = await pageBox(titleOf(printed));
		expect(title.y + title.height).toBeLessThanOrEqual(pageHeight);
		for (const box of await panelBoxes(printed, comic.id, comic.panels.length)) {
			expect(box.y + box.height).toBeLessThanOrEqual(pageHeight);
		}
	},
);

When('I open the viewer, and when I download it', async ({ page, browser, ctx }) => {
	const view = await new ViewPage(page, comicFrom(ctx).id).goto();
	const { html } = await downloadComic(view);
	ctx.reader = await openOffline(browser, html);
});

Then(
	'its cover comes first and its panels follow one after another, as before',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const reader = ctx.reader;
		expect(reader).toBeDefined();
		if (!reader) {
			return;
		}
		for (const opened of [page, reader]) {
			const title = await pageBox(titleOf(opened));
			const boxes = await panelBoxes(opened, comic.id, comic.panels.length);
			// The cover is about a screen tall and sits between the title and panel 1.
			expect(boxes[0].y - title.y).toBeGreaterThan(viewportHeight(opened) / 2);
			expect(rowTops(boxes)).toHaveLength(boxes.length);
			expectReadingOrder(boxes);
		}
	},
);
