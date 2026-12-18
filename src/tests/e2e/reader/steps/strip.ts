// Reading a quick strip: its title above one row of panels that wraps on a phone, on screen,
// in the downloaded file and in print, while other comics read as before (REQ-585).
import { expect, type Locator, type Page } from '@playwright/test';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { comicOf, stored } from '../../panelImages';
import { makeQuickStrip } from '../../quickStrip';
import { downloadFile, openFile } from '../downloadedFile';
import { LANDSCAPE, ReaderPage } from '../pages/readerPage';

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

const readerOf = (page: Page, ctx: Ctx) => new ReaderPage(page, comicOf(ctx));

async function panelBoxes(page: Page, ctx: Ctx, comic: Comic): Promise<Box[]> {
	const reader = readerOf(page, ctx);
	const boxes: Box[] = [];
	for (let number = 1; number <= comic.panels.length; number++) {
		boxes.push(await pageBox(reader.panelSection(number)));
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

/** Each panel starts after the one before: further down, or in the same row further along. */
function expectReadingOrder(boxes: Box[]) {
	for (let index = 1; index < boxes.length; index++) {
		const [before, after] = [boxes[index - 1]!, boxes[index]!];
		const sameRow = Math.abs(after.y - before.y) < ROW_TOLERANCE;
		expect(sameRow ? after.x > before.x : after.y > before.y, `panel ${index + 1} follows`).toBe(
			true,
		);
	}
}

/** The title is above the first panel, and no cover (about a screen tall) sits between them. */
async function expectTitleAbovePanels(page: Page, ctx: Ctx, comic: Comic) {
	const reader = readerOf(page, ctx);
	await expect(reader.title).toHaveText(comic.title);
	const title = await pageBox(reader.title);
	const [first] = await panelBoxes(page, ctx, comic);
	expect(title.y + title.height).toBeLessThanOrEqual(first!.y + ROW_TOLERANCE);
	expect(first!.y - (title.y + title.height)).toBeLessThan(viewportHeight(page) / 2);
	await expect(reader.main.getByRole('img')).toHaveCount(
		comic.panels.filter((panel) => panel.image).length,
	);
}

async function expectOneRow(page: Page, ctx: Ctx, comic: Comic) {
	expect(comic.panels.length).toBeGreaterThanOrEqual(3);
	const boxes = await panelBoxes(page, ctx, comic);
	expect(rowTops(boxes)).toHaveLength(1);
	expectReadingOrder(boxes);
}

/** The cover, about a screen tall, sits between the title and panel 1, and each panel has a row. */
async function expectCoverThenPanels(page: Page, ctx: Ctx, comic: Comic) {
	const title = await pageBox(readerOf(page, ctx).title);
	const boxes = await panelBoxes(page, ctx, comic);
	expect(boxes[0]!.y - title.y).toBeGreaterThan(viewportHeight(page) / 2);
	expect(rowTops(boxes)).toHaveLength(boxes.length);
	expectReadingOrder(boxes);
}

async function openViewer(page: Page, ctx: Ctx, viewport: { width: number; height: number }) {
	await page.setViewportSize(viewport);
	const reader = await readerOf(page, ctx).goto();
	await reader.imagesLoaded();
	ctx.comic = await stored(page, ctx);
	return reader;
}

const comicIn = (ctx: Ctx): Comic => {
	expect(ctx.comic, 'the comic was read').toBeDefined();
	return ctx.comic!;
};

Given('I made a quick strip from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comicUrl = await makeQuickStrip(page, url);
});

When('I open the viewer on a wide screen', async ({ page, ctx }) => {
	await openViewer(page, ctx, LANDSCAPE);
});

When('I open the viewer on a 320 px wide phone', async ({ page, ctx }) => {
	await openViewer(page, ctx, PHONE);
});

Then(
	'the title sits above the panels, with no cover or cover placeholder',
	async ({ page, ctx }) => {
		await expectTitleAbovePanels(page, ctx, comicIn(ctx));
	},
);

Then(
	'every panel sits side by side in one row, in reading order, each with its captions and dialogue',
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		await expectOneRow(page, ctx, comic);
		const reader = readerOf(page, ctx);
		for (const [index, { captions, dialogue }] of comic.panels.entries()) {
			const section = reader.panelSection(index + 1);
			for (const text of [...captions, ...dialogue.map((line) => line.text)]) {
				await expect(section).toContainText(text);
			}
		}
	},
);

Then(
	"the panels wrap onto more rows, in reading order, and the page doesn't scroll sideways",
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		// Still a strip, not a comic that stacks its panels under a cover.
		await expectTitleAbovePanels(page, ctx, comic);
		const boxes = await panelBoxes(page, ctx, comic);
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
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		await expectTitleAbovePanels(page, ctx, comic);
		await expectOneRow(page, ctx, comic);
	},
);

Then(
	'the title and every panel, side by side in one row, fit on the first page',
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		await expectTitleAbovePanels(page, ctx, comic);
		await expectOneRow(page, ctx, comic);
		const pageHeight = viewportHeight(page);
		const title = await pageBox(readerOf(page, ctx).title);
		expect(title.y + title.height).toBeLessThanOrEqual(pageHeight);
		for (const box of await panelBoxes(page, ctx, comic)) {
			expect(box.y + box.height).toBeLessThanOrEqual(pageHeight);
		}
	},
);

When('I open the viewer, and when I download it', async ({ page, ctx }) => {
	const reader = await openViewer(page, ctx, LANDSCAPE);
	// The Reader is checked here; the file then opens in this tab for the next step.
	await expectCoverThenPanels(page, ctx, comicIn(ctx));
	await openFile(page, await downloadFile(reader));
});

Then(
	'its cover comes first and its panels follow one after another, as before',
	async ({ page, ctx }) => {
		await expectCoverThenPanels(page, ctx, comicIn(ctx));
	},
);
