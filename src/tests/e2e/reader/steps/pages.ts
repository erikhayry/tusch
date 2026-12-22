// Only the panels on a page are read (REQ-593-12, REQ-593-13), in its layout (REQ-496-5 …
// REQ-496-7, REQ-525).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, type Ctx } from '../../bdd';
import { movePanel, setPageLayout } from '../../pageLayouts';
import { comicOf, openComic, stored } from '../../panelImages';
import { type Box, boxOf, expectInside, ReaderPage } from '../pages/readerPage';

Then(
	'it shows the panels that were {int} and {int}, one page each, and no empty page',
	async ({ page, ctx }, first: number, second: number) => {
		const before = ctx.panelsAsMade;
		expect(before, 'the panels were recorded before the move').toBeDefined();
		const comic = ctx.comic!;
		const textOf = (id: string) => {
			const panel = comic.panels.find((each) => each.id === id)!;
			return [...panel.captions, ...panel.dialogue.map(({ text }) => text)];
		};
		const reader = new ReaderPage(page, comicOf(ctx));
		// Each panel keeps its number in the comic, so the sections are taken in order.
		await expect(reader.panelHeadings).toHaveCount(2);
		await expect(reader.endCard).toContainText(m.panelCountMany({ count: 2 }));
		const shownNumbers = (await reader.panelHeadings.allInnerTexts()).map((name) =>
			Number(/\d+/.exec(name)?.[0]),
		);
		for (const [index, number] of [first, second].entries()) {
			const section = reader.panelSection(shownNumbers[index]!);
			for (const text of textOf(before![number - 1]!)) {
				await expect(section.getByText(text, { exact: false }).first()).toBeVisible();
			}
		}
		// The panel left off the pages shows nowhere.
		const shown = [first, second];
		const left = before!.find((_, index) => !shown.includes(index + 1))!;
		for (const text of textOf(left)) {
			await expect(reader.main.getByText(text, { exact: false })).toHaveCount(0);
		}
	},
);

// "I put panels 1, 2 and 3 on page 1 as …": the layout, then each later panel moved into its
// slot. Panel numbers follow the pages, so the panels keep theirs while they are moved in.
Given(
	/^I put panels ([\d, and]+) on page (\d+) as "([^"]+)"$/,
	async ({ page, ctx }, list: string, target: string, layout: string) => {
		await setPageLayout(page, ctx, Number(target), layout);
		const numbers = list.match(/\d+/g)?.map(Number) ?? [];
		for (const [slot, number] of numbers.entries()) {
			if (slot > 0) {
				await movePanel(page, ctx, number, `Page ${target}, slot ${slot + 1}`);
			}
		}
	},
);

/** A box in page coordinates, so boxes measured at different scroll positions compare. */
async function pageBoxOf(locator: ReturnType<ReaderPage['panelSection']>): Promise<Box> {
	await locator.scrollIntoViewIfNeeded();
	const box = await boxOf(locator);
	const scrollY = await locator.evaluate(() => window.scrollY);
	return { ...box, y: box.y + scrollY };
}

const readerIn = (page: Page, ctx: Ctx) => new ReaderPage(page, comicOf(ctx));

Then('the first two panels are side by side on one page', async ({ page, ctx }) => {
	const reader = readerIn(page, ctx);
	const [one, two, next] = [
		await pageBoxOf(reader.panelSection(1)),
		await pageBoxOf(reader.panelSection(2)),
		await pageBoxOf(reader.panelSection(3)),
	];
	// The same row, the second right of the first, both inside the screen's width.
	expect(Math.abs(two.y - one.y)).toBeLessThanOrEqual(2);
	expect(two.x).toBeGreaterThanOrEqual(one.x + one.width - 1);
	expect(two.x + two.width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
	// The next page starts below the pair.
	expect(next.y).toBeGreaterThanOrEqual(one.y + one.height - 1);
});

Then("the first panel's image fills its half of the page", async ({ page, ctx }) => {
	const reader = readerIn(page, ctx);
	await reader.imagesLoaded();
	const section = await boxOf(reader.panelSection(1));
	const main = await boxOf(reader.main);
	const picture = await boxOf(reader.panelImage(1));
	expect(section.width).toBeGreaterThan(main.width * 0.4);
	expect(section.width).toBeLessThanOrEqual(main.width * 0.55);
	expect(picture.width).toBeGreaterThanOrEqual(section.width * 0.9);
	expect(picture.height).toBeGreaterThanOrEqual(section.height * 0.9);
});

Then('its captions and speech bubbles are over the image', async ({ page, ctx }) => {
	const reader = readerIn(page, ctx);
	const image = await boxOf(reader.panelImage(1));
	const section = reader.panelSection(1);
	const boxes = [
		...(await reader.captions(section).all()),
		...(await reader.speech(section).all()),
	];
	expect(boxes.length).toBeGreaterThan(0);
	for (const box of boxes) {
		expectInside(await boxOf(box), image);
	}
});

type PrintedPage = { panels: number[]; areas: Record<number, number> };

/**
 * The panels on each printed page, cover first. A printed page starts at the nearest element
 * (the section, or a page around several) that breaks before it, found by the print rules.
 */
function printedPages(page: Page, labels: string[]): Promise<PrintedPage[]> {
	return page.evaluate((panelLabels) => {
		const starts: Element[] = [];
		const pages: { panels: number[]; areas: Record<number, number> }[] = [];
		const startOf = (element: Element): Element => {
			for (let at: Element | null = element; at && at.tagName !== 'MAIN'; at = at.parentElement) {
				if (getComputedStyle(at).breakBefore === 'page') {
					return at;
				}
			}
			return element;
		};
		const place = (element: Element, number: number) => {
			const start = startOf(element);
			let index = starts.indexOf(start);
			if (index < 0) {
				starts.push(start);
				pages.push({ panels: [], areas: {} });
				index = starts.length - 1;
			}
			if (number > 0) {
				const box = element.getBoundingClientRect();
				pages[index]!.panels.push(number);
				pages[index]!.areas[number] = box.width * box.height;
			}
		};
		const cover = document.querySelector('h1')?.parentElement;
		if (cover) {
			place(cover, 0);
		}
		panelLabels.forEach((label, index) => {
			const section = [...document.querySelectorAll('h2')]
				.find((heading) => heading.textContent?.trim() === label)
				?.closest('section');
			if (section) {
				place(section, index + 1);
			}
		});
		return pages;
	}, labels);
}

async function printed(page: Page, ctx: Ctx) {
	const count = ctx.comic?.panels.length ?? 0;
	expect(count, 'the comic was opened').toBeGreaterThan(0);
	return printedPages(
		page,
		Array.from({ length: count }, (_, index) => m.panelNumber({ number: index + 1 })),
	);
}

Then(
	'the second printed page holds panels {int}, {int} and {int}, with panel {int} the big one',
	async ({ page, ctx }, first: number, second: number, third: number, big: number) => {
		const pages = await printed(page, ctx);
		expect(pages[1]?.panels).toEqual([first, second, third]);
		for (const number of [first, second, third].filter((each) => each !== big)) {
			expect(pages[1]!.areas[big]).toBeGreaterThan(pages[1]!.areas[number]! * 1.5);
		}
	},
);

Then('the third printed page holds panel {int}', async ({ page, ctx }, number: number) => {
	expect((await printed(page, ctx))[2]?.panels).toEqual([number]);
});

// A Panels comic (#897): its pages give only which panels it reads and their order.

// Cover and settings' "Portrait only" is the Panels mode until #898 names it so.
Given('I switched it to Panels', async ({ page, ctx }) => {
	const workspace = await openComic(page, ctx);
	await workspace.openDetails();
	await workspace.chooseFormat('portrait');
	await expect.poll(async () => (await stored(page, ctx)).imageFormat).toBe('portrait');
	ctx.comic = await stored(page, ctx);
});

Then(
	"each panel is a page of its own, one under the other, in a phone's shape",
	async ({ page, ctx }) => {
		const reader = readerIn(page, ctx);
		const count = ctx.comic?.panels.length ?? 0;
		await expect(reader.panelHeadings).toHaveCount(count);
		let below = -Infinity;
		for (let number = 1; number <= count; number++) {
			const section = await pageBoxOf(reader.panelSection(number));
			const frame = await boxOf(reader.panelFrame(number));
			// Each starts below the one before: none shares a row, as panels on a page would.
			expect(section.y).toBeGreaterThanOrEqual(below - 1);
			below = section.y + section.height;
			expect(frame.height).toBeGreaterThan(frame.width);
		}
	},
);

Then(
	'each printed page after the cover holds one panel, in reading order',
	async ({ page, ctx }) => {
		const pages = await printed(page, ctx);
		const count = ctx.comic?.panels.length ?? 0;
		expect(pages.slice(1).map(({ panels }) => panels)).toEqual(
			Array.from({ length: count }, (_, index) => [index + 1]),
		);
	},
);
