import { m } from '#lib/paraglide/messages.js';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { luminance } from '../../../../../../../tests/e2e/contrast';
import { orientationsOf } from '../../../../../../../tests/e2e/imageFormat';
import { activate, tabTo } from '../../../../../../../tests/e2e/keyboard';
import { themeButton } from '../../../../../../../tests/e2e/theme';
import { LANDSCAPE_VIEWPORT } from '../utils/downloadedComic';
import { pageColours } from '../utils/pageColours';
import { placeholderFrames } from '../utils/placeholderFrames';
import { A4_VIEWPORT, openPrinted } from '../utils/printedComic';
import { ViewPage } from '../utils/viewPage';

const viewOf = (page: Page, ctx: Ctx) => new ViewPage(page, comicFrom(ctx).id);
const countText = (count: number) => (count === 1 ? m.panelCountOne() : m.panelCount({ count }));

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('expected a visible element');
	}
	return box;
}

// REQ-299-1

Then(
	'its only banner holds {string}, the title as plain text on one line with an ellipsis, {string} and {string}, with no wordmark and no navigation',
	async ({ page, ctx }, back: string, download: string, theme: string) => {
		expect([back, download, theme]).toEqual([m.backToEditing(), m.downloadComic(), m.theme()]);
		const comic = comicFrom(ctx);
		const view = viewOf(page, ctx);
		await expect(view.header).toHaveCount(1);
		await expect(view.main.getByRole('banner')).toHaveCount(0);
		await expect(view.headerBackLink).toHaveAttribute('href', `/comic/${comic.id}`);
		await expect(view.header.getByRole('link', { name: download, exact: true })).toHaveAttribute(
			'download',
		);
		await expect(themeButton(page)).toBeVisible();
		await expect(page.getByRole('link', { name: m.tusch(), exact: true })).toHaveCount(0);
		await expect(page.getByRole('navigation')).toHaveCount(0);
		// Plain text, not a heading: the page's only heading is the <h1> over the cover.
		await expect(view.header.getByRole('heading')).toHaveCount(0);
		const title = view.header.getByText(comic.title, { exact: true });
		await expect(title).toBeVisible();
		expect(
			await title.evaluate((element) => {
				const { whiteSpace, textOverflow, overflow } = getComputedStyle(element);
				return { whiteSpace, textOverflow, overflow };
			}),
		).toEqual({ whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' });
	},
);

Then('the header stays at the top when I scroll to the last panel', async ({ page, ctx }) => {
	const view = viewOf(page, ctx);
	await view.panelSection(comicFrom(ctx).panels.length).scrollIntoViewIfNeeded();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
	await expect(view.header).toBeInViewport({ ratio: 1 });
	expect((await boxOf(view.header)).y).toBeLessThanOrEqual(1);
});

Then(
	'{string} and {string} are icon buttons of at least 36 px with those names, which Tab reaches',
	async ({ page, ctx }, back: string, download: string) => {
		const view = viewOf(page, ctx);
		for (const name of [back, download]) {
			expect([m.backToEditing(), m.downloadComic()]).toContain(name);
			const link = view.header.getByRole('link', { name, exact: true });
			await expect(link).toBeVisible();
			// The icon is decorative; the name comes from aria-label alone.
			await expect(link).toHaveAttribute('aria-label', name);
			await expect(link.locator('[aria-hidden="true"]')).not.toHaveCount(0);
			// The library's icon button (36 px), above WCAG 2.2's 24 px target (#457).
			const box = await boxOf(link);
			expect(box.width).toBeGreaterThanOrEqual(36);
			expect(box.height).toBeGreaterThanOrEqual(36);
			await tabTo(page, link);
		}
	},
);

// REQ-299-2

Then(
	/^after the last panel it shows "(.+)", (the panel count|"1 panel") and a hidden "·", and the links "(.+)", "(.+)" and "(.+)"$/,
	async (
		{ page, ctx },
		theEnd: string,
		count: string,
		download: string,
		back: string,
		all: string,
	) => {
		expect([theEnd, download, back, all]).toEqual([
			m.theEnd(),
			m.downloadComic(),
			m.backToEditing(),
			m.allComics(),
		]);
		const comic = comicFrom(ctx);
		const view = viewOf(page, ctx);
		const panels = comic.panels.length;
		expect(count === 'the panel count' ? panels > 1 : panels === 1).toBe(true);
		const end = view.main.getByText(theEnd);
		await expect(end).toBeVisible();
		await expect(view.main.getByText(countText(panels), { exact: true })).toBeVisible();
		await expect(view.main.locator('[aria-hidden="true"]', { hasText: '·' })).not.toHaveCount(0);
		await expect(view.endingBackLink).toHaveAttribute('href', `/comic/${comic.id}`);
		await expect(view.allComicsLink).toHaveAttribute('href', '/');
		await expect(view.main.getByRole('link', { name: download, exact: true })).toHaveAttribute(
			'download',
		);
		expect((await boxOf(end)).y).toBeGreaterThan((await boxOf(view.panelSection(panels))).y + 1);
	},
);

Then(
	'{string} opens my library, and {string} opens its comic page',
	async ({ page, ctx }, all: string, back: string) => {
		expect([all, back]).toEqual([m.allComics(), m.backToEditing()]);
		const view = viewOf(page, ctx);
		await activate(page, view.allComicsLink);
		await expect(page).toHaveURL((url) => url.pathname === '/');
		await view.goto();
		await activate(page, view.endingBackLink);
		await expect(page).toHaveURL(`/comic/${comicFrom(ctx).id}`);
	},
);

// REQ-89-1 to REQ-89-4

When(
	/^I print (the viewer|the downloaded file)( on a landscape page)?$/,
	async ({ page, browser, ctx }, target: string, landscape: string | undefined) => {
		ctx.printed = await openPrinted(
			target === 'the viewer' ? 'viewer' : 'downloaded file',
			{ page, browser },
			comicFrom(ctx),
			landscape ? LANDSCAPE_VIEWPORT : A4_VIEWPORT,
		);
	},
);

const printedOf = (ctx: Ctx) => {
	if (!ctx.printed) {
		throw new Error('nothing was printed');
	}
	return ctx.printed;
};

/** The cover: the box that holds the comic's only `<h1>`, the title (REQ-283-5). */
const coverOf = (page: Page) => page.getByRole('heading', { level: 1 }).locator('xpath=..');
const sectionOf = (page: Page, number: number) =>
	page.locator('section', {
		has: page.getByRole('heading', { name: m.panel({ number }), level: 2, exact: true }),
	});
const styleOf = (locator: Locator, properties: string[]) =>
	locator.evaluate((element, names) => {
		const style = getComputedStyle(element);
		return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
	}, properties);

Then(
	'the cover and every panel are kept whole, and each panel starts a new page',
	async ({ ctx }) => {
		const printed = printedOf(ctx);
		const comic = comicFrom(ctx);
		expect(comic.panels.length).toBeGreaterThanOrEqual(2);
		expect(await styleOf(coverOf(printed), ['break-inside'])).toEqual({ 'break-inside': 'avoid' });
		for (let number = 1; number <= comic.panels.length; number++) {
			expect(await styleOf(sectionOf(printed, number), ['break-inside', 'break-before'])).toEqual({
				'break-inside': 'avoid',
				'break-before': 'page',
			});
		}
	},
);

Then(
	"the cover and every panel fit on an A4 page, with panel 1's captions and speech over its image",
	async ({ ctx }) => {
		const printed = printedOf(ctx);
		const comic = comicFrom(ctx);
		expect((await boxOf(coverOf(printed))).height).toBeLessThanOrEqual(A4_VIEWPORT.height);
		for (let number = 1; number <= comic.panels.length; number++) {
			const section = await boxOf(sectionOf(printed, number));
			expect(section.height).toBeGreaterThan(0);
			expect(section.height).toBeLessThanOrEqual(A4_VIEWPORT.height);
			expect(section.width).toBeLessThanOrEqual(A4_VIEWPORT.width);
		}
		const [panel] = comic.panels;
		const image = await boxOf(sectionOf(printed, 1).getByRole('img'));
		const texts = [...(panel?.captions ?? []), ...(panel?.dialogue ?? []).map(({ text }) => text)];
		expect(texts.length).toBeGreaterThan(0);
		for (const text of texts) {
			const box = await boxOf(sectionOf(printed, 1).getByText(text));
			expect(box.x).toBeGreaterThanOrEqual(image.x - 1);
			expect(box.y).toBeGreaterThanOrEqual(image.y - 1);
			expect(box.x + box.width).toBeLessThanOrEqual(image.x + image.width + 1);
			expect(box.y + box.height).toBeLessThanOrEqual(image.y + image.height + 1);
		}
	},
);

Then('the page is white with dark text, and colour contrast passes', async ({ ctx }) => {
	const printed = printedOf(ctx);
	const { background, text } = await pageColours(printed);
	expect(luminance(background)).toBeGreaterThan(0.9);
	expect(luminance(text)).toBeLessThan(0.1);
	const { violations } = await new AxeBuilder({ page: printed })
		.withRules(['color-contrast'])
		.analyze();
	expect(violations).toEqual([]);
});

Then('the cover and every panel are outlined frames with no fill', async ({ ctx }) => {
	const printed = printedOf(ctx);
	const comic = comicFrom(ctx);
	expect(comic.cover).toBeUndefined();
	expect(comic.panels.every((panel) => !panel.image)).toBe(true);
	// Narrow enough to skip the small decorative marks, wide enough for every frame.
	const frames = await placeholderFrames(printed.getByRole('main'), A4_VIEWPORT.width / 2);
	expect(frames).toHaveLength(1 + comic.panels.length);
	for (const frame of frames) {
		expect(frame.background).toBe('rgba(0, 0, 0, 0)');
		expect(frame.borderStyle).not.toBe('none');
		expect(parseFloat(frame.borderWidth)).toBeGreaterThan(0);
	}
});

Then(
	"the header and the ending block's links are hidden, but {string} and the panel count are printed",
	async ({ ctx }, theEnd: string) => {
		expect(theEnd).toBe(m.theEnd());
		const comic = comicFrom(ctx);
		const view = new ViewPage(printedOf(ctx), comic.id);
		await expect(view.header).toBeHidden();
		await expect(view.endingBackLink).toBeHidden();
		await expect(view.allComicsLink).toBeHidden();
		await expect(
			view.main.getByRole('link', { name: m.downloadComic(), exact: true }),
		).toBeHidden();
		await expect(view.main.getByText(theEnd)).toBeVisible();
		await expect(
			view.main.getByText(countText(comic.panels.length), { exact: true }),
		).toBeVisible();
	},
);

Then('the cover and panel 1 show their portrait images', async ({ ctx }) => {
	const printed = printedOf(ctx);
	// The cover and panel 1 are the comic's only <picture>s.
	await expect(printed.locator('picture')).toHaveCount(2);
	// Printing switches media after the file loaded on screen with landscape images; the
	// browser swaps in the portrait sources asynchronously, so wait for it to settle.
	await expect
		.poll(() => orientationsOf(printed.locator('picture img')))
		.toEqual(['portrait', 'portrait']);
});
