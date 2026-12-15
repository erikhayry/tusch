import { expect, type Page } from '@playwright/test';
import { comicFrom, Then } from '../../../../../../../tests/e2e/bdd';
import { loadedImageCount } from '../utils/downloadedComic';
import { ViewPage } from '../utils/viewPage';
import { m } from '#lib/paraglide/messages.js';

type Box = { x: number; y: number; width: number; height: number };

/**
 * The box in page coordinates. The panels are measured after scrolling to each other, so a
 * viewport position would not compare; the scroll offset is read with the box.
 */
async function boxOf(locator: ReturnType<ViewPage['panelSection']>): Promise<Box> {
	await locator.scrollIntoViewIfNeeded();
	const box = await locator.boundingBox();
	expect(box, `${locator} is laid out`).not.toBeNull();
	const scrollY = await locator.evaluate(() => window.scrollY);
	return { ...(box as Box), y: (box as Box).y + scrollY };
}

Then('the first two panels are side by side on one page', async ({ page: appPage, ctx }) => {
	// In the downloaded file the comic is read in its own page.
	const page = ctx.reader ?? appPage;
	const view = new ViewPage(page, comicFrom(ctx).id);
	const [first, second, third] = [1, 2, 3].map((number) => view.panelSection(number));
	const one = await boxOf(first);
	const two = await boxOf(second);
	// Same row, the second to the right of the first, both inside the screen's width.
	expect(Math.abs(two.y - one.y)).toBeLessThanOrEqual(2);
	expect(two.x).toBeGreaterThanOrEqual(one.x + one.width - 1);
	expect(two.x + two.width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
	// The next page starts below the pair.
	const next = await boxOf(third);
	expect(next.y).toBeGreaterThanOrEqual(one.y + one.height - 1);
});

Then("the first panel's image fills its half of the page", async ({ page, ctx }) => {
	const view = new ViewPage(page, comicFrom(ctx).id);
	const image = view.panelImage(1);
	await expect(image, 'the first panel has an image').toBeVisible();
	await loadedImageCount(page);
	const section = await boxOf(view.panelSection(1));
	const main = (await view.main.boundingBox()) as Box;
	const picture = (await image.boundingBox()) as Box;
	expect(section.width).toBeGreaterThan(main.width * 0.4);
	expect(section.width).toBeLessThanOrEqual(main.width * 0.55);
	expect(picture.width).toBeGreaterThanOrEqual(section.width * 0.9);
	expect(picture.height).toBeGreaterThanOrEqual(section.height * 0.9);
});

Then('its captions and speech bubbles are over the image', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const view = new ViewPage(page, comic.id);
	const image = (await view.panelImage(1).boundingBox()) as Box;
	const [panel] = comic.panels;
	const texts = [...panel.captions, ...panel.dialogue.map((line) => line.text)];
	expect(texts.length).toBeGreaterThan(0);
	for (const text of texts) {
		const box = await view.panelSection(1).getByText(text).boundingBox();
		expect(box, `"${text}" is shown`).not.toBeNull();
		expect(box?.x).toBeGreaterThanOrEqual(image.x - 1);
		expect(box?.y).toBeGreaterThanOrEqual(image.y - 1);
		expect((box?.x ?? Infinity) + (box?.width ?? 0)).toBeLessThanOrEqual(image.x + image.width + 1);
		expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual(
			image.y + image.height + 1,
		);
	}
});

type PrintedPage = { panels: number[]; areas: Record<number, number> };

/**
 * The panels on each printed page, cover first. A printed page starts at the nearest element
 * (the section itself, or a wrapper around several) that breaks before it: found by what the
 * print rules say, not by class names. A page's panels sit in one element that fits on A4.
 */
function printedPages(page: Page, labels: string[]): Promise<PrintedPage[]> {
	return page.evaluate((panelLabels) => {
		const starts: Element[] = [];
		const pages: { panels: number[]; boxes: Record<number, DOMRect> }[] = [];
		const startOf = (element: Element): Element => {
			for (let el: Element | null = element; el && el.tagName !== 'MAIN'; el = el.parentElement) {
				if (getComputedStyle(el).breakBefore === 'page') {
					return el;
				}
			}
			return element;
		};
		const place = (element: Element, number: number) => {
			const start = startOf(element);
			let index = starts.indexOf(start);
			if (index < 0) {
				starts.push(start);
				pages.push({ panels: [], boxes: {} });
				index = starts.length - 1;
			}
			if (number > 0) {
				pages[index].panels.push(number);
				pages[index].boxes[number] = element.getBoundingClientRect();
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
		return pages.map(({ panels, boxes }) => ({
			panels,
			areas: Object.fromEntries(
				Object.entries(boxes).map(([number, box]) => [number, box.width * box.height]),
			),
		}));
	}, labels);
}

async function printedPagesOf(ctx: Parameters<typeof comicFrom>[0]) {
	const printed = ctx.opened;
	if (!printed) {
		throw new Error('No page yet: use "When I open it in …" first');
	}
	const labels = comicFrom(ctx).panels.map((_, index) => m.panel({ number: index + 1 }));
	return printedPages(printed, labels);
}

Then(
	'the second printed page holds panels {int}, {int} and {int}, with panel {int} the big one',
	async ({ ctx }, first: number, second: number, third: number, big: number) => {
		const pages = await printedPagesOf(ctx);
		expect(pages[1]?.panels).toEqual([first, second, third]);
		const others = [first, second, third].filter((number) => number !== big);
		for (const number of others) {
			expect(pages[1].areas[big]).toBeGreaterThan(pages[1].areas[number] * 1.5);
		}
	},
);

Then('the third printed page holds panel {int}', async ({ ctx }, number: number) => {
	expect((await printedPagesOf(ctx))[2]?.panels).toEqual([number]);
});

Then(
	'it shows the panels that were {int} and {int}, one page each, and no empty page',
	async ({ page: appPage, ctx }, first: number, second: number) => {
		// In the downloaded file the comic is read in its own page.
		const page = ctx.reader ?? appPage;
		const view = new ViewPage(page, comicFrom(ctx).id);
		// Panel numbers follow the pages, so a panel on the side keeps its number and is left out.
		await expect(view.panelHeadings).toHaveCount(2);
		const [one, two] = [first, second].map((number) => view.panelSection(number));
		await expect(one).toHaveCount(1);
		await expect(two).toHaveCount(1);
		const upper = await boxOf(one);
		const lower = await boxOf(two);
		// One page each, the second below the first, with no page-sized gap between them.
		expect(lower.y).toBeGreaterThanOrEqual(upper.y + upper.height - 1);
		expect(lower.y - (upper.y + upper.height)).toBeLessThan(upper.height / 2);
	},
);
