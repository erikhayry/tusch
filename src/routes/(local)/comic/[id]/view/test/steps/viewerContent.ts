import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../../tests/e2e/bdd';
import { luminance } from '../../../../../../../tests/e2e/contrast';
import { deleteCover } from '../../../../../../../tests/e2e/cover';
import { confirmDeletion } from '../../../../../../../tests/e2e/confirm';
import { createComic, storedComic } from '../../../../../../../tests/e2e/createdComic';
import { EXAMPLE_KEPT, seedComics } from '../../../../../../../tests/e2e/examples';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { orientationOf } from '../../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { themeButton } from '../../../../../../../tests/e2e/theme';
import { changeTitle } from '../../../test/steps/title';
import { precedes } from '../../../test/utils/overview';
import { boxOf, expectInside } from '../utils/boxes';
import {
	downloadComic,
	downloadLink,
	LANDSCAPE_VIEWPORT,
	loadedImageCount,
	openOffline,
	PORTRAIT_VIEWPORT,
} from '../utils/downloadedComic';
import { pageColours } from '../utils/pageColours';
import { placeholderFrames, themeColour } from '../utils/placeholderFrames';
import { ViewPage } from '../utils/viewPage';
import { createViewableComic, removeStoredFile } from '../utils/viewableComic';

const EMPTY_TITLE_URL = 'https://example.com/article/mock-error:empty-title';

const viewOf = (page: Page, ctx: { comic?: Comic }) => new ViewPage(page, comicFrom(ctx).id);

/** The reader text of a panel: its captions, then the text of each line. */
const panelTexts = ({ captions, dialogue }: Comic['panels'][number]) => [
	...captions,
	...dialogue.map(({ text }) => text),
];

/** Editing data the reader never sees: what the comic was made from and how. */
function editingData(comic: Comic): string[] {
	return [
		...comic.panels.map(({ visualDescription }) => visualDescription),
		...comic.characters.map(({ description }) => description?.masterVisualPrompt ?? ''),
		comic.story ?? '',
		comic.source ?? '',
	].filter(Boolean);
}

const EDITING_HEADINGS = () => [m.settings(), m.source(), m.comicStyle(), m.panels()];

async function expectNoEditingData(page: Page, scope: Locator, comic: Comic) {
	for (const name of EDITING_HEADINGS()) {
		await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
	}
	for (const text of editingData(comic)) {
		await expect(scope).not.toContainText(text);
	}
}

/** Every panel's hidden heading, captions and dialogue, in order. */
async function expectEveryPanel(page: Page, comic: Comic) {
	await expect(page.getByRole('heading', { level: 2 })).toHaveCount(comic.panels.length);
	for (const [index, panel] of comic.panels.entries()) {
		await expect(
			page.getByRole('heading', { name: m.panel({ number: index + 1 }), level: 2, exact: true }),
		).toBeAttached();
		for (const text of panelTexts(panel)) {
			await expect(page.getByText(text, { exact: panel.captions.includes(text) })).toBeVisible();
		}
	}
}

/**
 * Panel `number` has no image: a decorative frame sized like a panel image
 * (REQ-283-4) lies under its boxes, hidden from assistive technology, without an `<img>`.
 */
async function expectPlaceholderFrame(page: Page, view: ViewPage, number: number, caption: string) {
	const main = await boxOf(view.main);
	const section = view.panelSection(number);
	await expect(section.getByRole('img')).toHaveCount(0);
	const frames = await placeholderFrames(section, main.width * 0.9);
	expect(frames).toHaveLength(1);
	const [frame] = frames;
	expect(frame.hasImage).toBe(false);
	const height = page.viewportSize()?.height ?? 0;
	expect(frame.height).toBeGreaterThan(height * 0.8);
	expect(frame.height).toBeLessThan(height);
	expectInside(await boxOf(section.getByText(caption, { exact: true })), frame);
	// Theme colours, cycled by panel index.
	const tones = ['--chart-1', '--chart-3', '--chart-5'];
	expect(frame.background).toBe(await themeColour(page, tones[(number - 1) % tones.length]));
}

Given('I made a comic with a cover and an image for its first panel', async ({ page, ctx }) => {
	ctx.comic = await createViewableComic(page);
});

When('I open the viewer', async ({ page, ctx }) => {
	await viewOf(page, ctx).goto();
});

// REQ-87-1

Then(
	'a {string} link to my library comes before the title, and a {string} link after it, both before the first card',
	async ({ page }, back: string, view: string) => {
		expect([back, view]).toEqual([m.back(), m.viewComic()]);
		const backLink = page.getByRole('link', { name: back, exact: true });
		const viewLink = page.getByRole('link', { name: view, exact: true });
		const h1 = page.getByRole('heading', { level: 1 });
		await expect(backLink).toHaveAttribute('href', '/');
		await expect(page.getByRole('button', { name: view })).toHaveCount(0);
		expect(await precedes(backLink, h1)).toBe(true);
		expect(await precedes(h1, viewLink)).toBe(true);
		expect(await precedes(viewLink, page.getByRole('heading', { level: 2 }).first())).toBe(true);
	},
);

Then('neither link adds a heading', async ({ page }) => {
	await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
	for (const name of [m.back(), m.viewComic()]) {
		await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
	}
});

When('I follow {string}', async ({ page }, name: string) => {
	// The comic page's "View comic" and the panel page's "Read comic" (REQ-298-3).
	expect([m.viewComic(), m.readThisComic()]).toContain(name);
	await activate(page, page.getByRole('link', { name, exact: true }));
});

Then(
	'the viewer opens, with a {string} link in its header and another in its ending block',
	async ({ page, ctx }, name: string) => {
		expect(name).toBe(m.backToEditing());
		const { id } = comicFrom(ctx);
		await expect(page).toHaveURL(`/comic/${id}/view`);
		const view = viewOf(page, ctx);
		for (const link of [view.headerBackLink, view.endingBackLink]) {
			await expect(link).toHaveAttribute('href', `/comic/${id}`);
		}
	},
);

When("I follow {string} in the viewer's header", async ({ page, ctx }, name: string) => {
	expect(name).toBe(m.backToEditing());
	await activate(page, viewOf(page, ctx).headerBackLink);
});

Then("I'm back on its comic page", async ({ page, ctx }) => {
	await expect(page).toHaveURL(`/comic/${comicFrom(ctx).id}`);
});

// REQ-87-2

Then("the comic's title is its only h1, over the cover", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const view = viewOf(page, ctx);
	await expect(view.title).toHaveCount(1);
	await expect(view.title).toHaveText(comic.title);
	// The cover is the image outside the panel sections (it shares its alt text with panel 1 in the mock).
	const cover = page.locator('main > .cover img');
	await expect(cover).toHaveCount(1);
	await expect(cover).toHaveAttribute('alt', String(comic.cover?.alt));
});

Then(
	'every panel follows in order, with a hidden {string} heading, its captions and its dialogue',
	async ({ page, ctx }, heading: string) => {
		expect(heading).toBe(m.panel({ number: 0 }).replace('0', '<n>'));
		const comic = comicFrom(ctx);
		const view = viewOf(page, ctx);
		await expectEveryPanel(page, comic);
		for (const [index] of comic.panels.entries()) {
			await expect(view.panelHeadings.nth(index)).toHaveText(m.panel({ number: index + 1 }));
		}
		for (const number of [1, 2]) {
			const box = await view.panelHeading(number).boundingBox();
			// Visually hidden text collapses to at most a pixel.
			expect(box === null || (box.width <= 1 && box.height <= 1)).toBe(true);
		}
	},
);

Then('panel 1 shows its image', async ({ page, ctx }) => {
	await expect(viewOf(page, ctx).panelImage(1)).toBeVisible();
});

Then(
	'a comic with an empty title reads {string} in the viewer',
	async ({ page }, untitled: string) => {
		expect(untitled).toBe(m.untitledComic());
		const id = await createComic(page, EMPTY_TITLE_URL);
		expect((await storedComic(page, id)).title).toBe('');
		const view = await new ViewPage(page, id).goto();
		await expect(view.title).toHaveText(untitled);
		await expect(page).toHaveTitle(`${untitled} · Tusch`);
	},
);

// REQ-87-3, REQ-88-1

async function expectOnlyTheThemeButton(page: Page) {
	await expect(page.locator('form')).toHaveCount(0);
	// The header's Theme button is the viewer's only control (REQ-299-1).
	await expect(page.getByRole('button')).toHaveCount(1);
	await expect(themeButton(page)).toHaveCount(1);
}

Then('it has no form and no button but {string}', async ({ page }, name: string) => {
	expect(name).toBe(m.theme());
	await expectOnlyTheThemeButton(page);
});

Then(
	'it shows no visual descriptions, character looks, style, source, story, character list, setting or head crops',
	async ({ page, ctx }) => {
		const view = viewOf(page, ctx);
		await expect(view.title).toBeVisible();
		await expectNoEditingData(page, view.main, comicFrom(ctx));
		await expect(page.getByRole('heading', { name: m.characters(), exact: true })).toHaveCount(0);
		// Only the cover and panel 1's image: no dialogue head crops.
		await expect(view.images).toHaveCount(2);
	},
);

// REQ-87-4

Then(
	'panel 2 shows its heading, captions and dialogue over a placeholder frame, and no image',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const view = viewOf(page, ctx);
		const second = comic.panels[1];
		expect(second.image).toBeUndefined();
		await expect(view.panelHeading(2)).toBeAttached();
		for (const text of panelTexts(second)) {
			await expect(view.panelSection(2).getByText(text)).toBeVisible();
		}
		// Cover plus panel 1 only.
		await expect(view.images).toHaveCount(2);
		await expectPlaceholderFrame(page, view, 2, second.captions[0]);
	},
);

Then(
	'every panel shows its heading, captions and dialogue over a placeholder frame, and no image',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const view = viewOf(page, ctx);
		await expectEveryPanel(page, comic);
		await expect(view.images).toHaveCount(0);
		for (const number of [1, 2]) {
			await expectPlaceholderFrame(page, view, number, comic.panels[number - 1].captions[0]);
		}
	},
);

Then('only the title and the cover show, with no panel headings', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const view = viewOf(page, ctx);
	expect(comic.panels).toEqual([]);
	await expect(view.title).toHaveText(comic.title);
	await expect(page.getByRole('img', { name: comic.cover?.alt, exact: true })).toBeVisible();
	await expect(view.panelHeadings).toHaveCount(0);
	await expect(view.images).toHaveCount(1);
});

// REQ-88-1

Given(/^I made a comic titled "(.*)"$/, async ({ page, ctx }, title: string) => {
	if (title === '') {
		const id = await createComic(page, EMPTY_TITLE_URL);
		ctx.comic = await storedComic(page, id);
		expect(ctx.comic.title).toBe('');
		return;
	}
	const id = await createComic(page);
	await changeTitle(page, id, title);
	await expect.poll(async () => (await storedComic(page, id)).title).toBe(title);
	ctx.comic = await storedComic(page, id);
});

Then(
	'it has a {string} link in its header and another in its ending block, and still no form and no button but {string}',
	async ({ page }, download: string, theme: string) => {
		expect([download, theme]).toEqual([m.downloadComic(), m.theme()]);
		for (const place of ['header', 'ending'] as const) {
			const link = downloadLink(page, place);
			await expect(link).toHaveCount(1);
			await expect(link).toBeVisible();
			await expect(link).toHaveAttribute('download');
		}
		await expectOnlyTheThemeButton(page);
	},
);

Then(/^both save the same file, "(.*)"$/, async ({ page, ctx }, fileName: string) => {
	const view = viewOf(page, ctx);
	const fromHeader = await downloadComic(view, 'header');
	const fromEnding = await downloadComic(view, 'ending');
	expect(fromHeader.fileName).toBe(fileName);
	expect(fromEnding.fileName).toBe(fileName);
	expect(fromEnding.html).toBe(fromHeader.html);
});

// REQ-88-2, REQ-88-3, REQ-88-4

When('I download it and open the file with no network', async ({ page, browser, ctx }) => {
	const { html } = await downloadComic(await viewOf(page, ctx).goto());
	ctx.downloadedHtml = html;
	ctx.reader = await openOffline(browser, html);
});

function readerFrom(ctx: { reader?: Page }): Page {
	if (!ctx.reader) {
		throw new Error('No file is open: a step must download the comic first');
	}
	return ctx.reader;
}

function downloadedHtml(ctx: { downloadedHtml?: string }): string {
	if (ctx.downloadedHtml === undefined) {
		throw new Error('No file was downloaded');
	}
	return ctx.downloadedHtml;
}

Then(
	'the file shows the title and every panel with its heading, captions and dialogue',
	async ({ ctx }) => {
		const comic = comicFrom(ctx);
		const reader = readerFrom(ctx);
		await expect(reader.getByRole('heading', { level: 1 })).toHaveText(comic.title);
		await expectEveryPanel(reader, comic);
	},
);

/** The `src` each image of the file loaded from. */
const imageSources = (page: Page) =>
	page
		.locator('img')
		.evaluateAll((images) => images.map((image) => (image as HTMLImageElement).currentSrc));

Then('its images are embedded as data URLs and its CSS is inlined', async ({ ctx }) => {
	const reader = readerFrom(ctx);
	// The cover and panel 1's image.
	expect(await loadedImageCount(reader)).toBe(2);
	expect((await imageSources(reader)).every((src) => src.startsWith('data:'))).toBe(true);
	expect(downloadedHtml(ctx)).not.toMatch(/blob:|https?:\/\//);
	// The CSS is inlined: the document links no stylesheet.
	await expect(reader.locator('link')).toHaveCount(0);
});

Then('it has no script, form, button, link or editing data', async ({ ctx }) => {
	const reader = readerFrom(ctx);
	expect(downloadedHtml(ctx)).not.toMatch(/<script/i);
	for (const selector of ['script', 'form', 'button', 'a[href]', 'input', 'select', 'textarea']) {
		await expect(reader.locator(selector)).toHaveCount(0);
	}
	await expectNoEditingData(reader, reader.locator('body'), comicFrom(ctx));
});

Then('it follows the colour scheme of whoever opens it', async ({ browser, ctx }) => {
	for (const scheme of ['light', 'dark'] as const) {
		const offline = await openOffline(browser, downloadedHtml(ctx), LANDSCAPE_VIEWPORT, scheme);
		const { background, text, colorScheme } = await pageColours(offline);
		expect(colorScheme).toContain(scheme);
		expect(luminance(background) < luminance(text)).toBe(scheme === 'dark');
		await offline.context().close();
	}
});

Then(
	'an example comic from an earlier visit downloads with its bundled images embedded',
	async ({ page, browser }) => {
		// Only a stored example from an earlier visit has images in static/ rather than OPFS (#326).
		await seedComics(page, [EXAMPLE_KEPT]);
		const view = await new ViewPage(page, EXAMPLE_KEPT.id).goto();
		const viewerImages = await view.images.count();
		expect(viewerImages).toBeGreaterThan(0);
		const offline = await openOffline(browser, (await downloadComic(view)).html);
		expect(await loadedImageCount(offline)).toBe(viewerImages);
		expect((await imageSources(offline)).every((src) => src.startsWith('data:'))).toBe(true);
	},
);

Then(
	/^panel 1 shows the (landscape|portrait) image on a landscape screen and the (landscape|portrait) image on a portrait one$/,
	async ({ ctx }, onLandscape: string, onPortrait: string) => {
		const reader = readerFrom(ctx);
		const section = reader.locator('section', {
			has: reader.getByRole('heading', { name: m.panel({ number: 1 }), level: 2, exact: true }),
		});
		// With both variants the panel is a <picture>; with one it is a plain image.
		await expect(section.locator('picture')).toHaveCount(onLandscape === onPortrait ? 0 : 1);
		// With both, the cover (made with both) switches too.
		const images =
			onLandscape === onPortrait
				? [section.getByRole('img')]
				: await reader.locator('picture img').all();
		for (const [viewport, expected] of [
			[LANDSCAPE_VIEWPORT, onLandscape],
			[PORTRAIT_VIEWPORT, onPortrait],
		] as const) {
			await reader.setViewportSize(viewport);
			// The image loaded for the previous viewport still counts as loaded, so the switch to
			// this viewport's source can land later; poll for it.
			for (const image of images) {
				await expect.poll(() => orientationOf(image)).toBe(expected);
			}
		}
	},
);

Given('the browser has lost its image files', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const sources = [
		comic.cover?.landscape?.src,
		comic.cover?.portrait?.src,
		comic.panels[0].image?.landscape?.src,
		comic.panels[0].image?.portrait?.src,
	].filter((src): src is string => Boolean(src));
	expect(sources.length).toBeGreaterThanOrEqual(3);
	for (const src of sources) {
		await removeStoredFile(page, src);
	}
});

Then('it has no image', async ({ ctx }) => {
	await expect(readerFrom(ctx).locator('img')).toHaveCount(0);
});

// REQ-283-1

/** Remove a panel's captions or lines through the panel page, as a user would. */
async function removeAll(page: Page, comic: Comic, kind: 'captions' | 'dialogue') {
	const panel = comic.panels[0];
	await gotoHydrated(page, `/comic/${comic.id}/${panel.id}`);
	const label = kind === 'captions' ? m.deleteCaption : m.deleteDialogue;
	for (let remaining = panel[kind].length; remaining > 0; remaining--) {
		await activate(page, page.getByRole('button', { name: label({ number: 1 }), exact: true }));
		await confirmDeletion(page);
		await expect(page.getByRole('button', { name: label({ number: remaining }) })).toHaveCount(0);
	}
}

Given(
	/^panel 1 has (only captions|only dialogue|captions and dialogue)$/,
	async ({ page, ctx }, text: string) => {
		const comic = comicFrom(ctx);
		expect(comic.panels[0].captions.length).toBeGreaterThan(0);
		expect(comic.panels[0].dialogue.length).toBeGreaterThan(0);
		if (text === 'only captions') {
			await removeAll(page, comic, 'dialogue');
		} else if (text === 'only dialogue') {
			await removeAll(page, comic, 'captions');
		}
		ctx.comic = await storedComic(page, comic.id);
	},
);

const boxesOf = async (page: Page, texts: string[]) => {
	const boxes = [];
	for (const text of texts) {
		boxes.push(await boxOf(page.getByText(text, { exact: true })));
	}
	return boxes;
};

const lineTexts = (comic: Comic) => comic.panels[0].dialogue.map(({ text }) => text);

Then("the captions sit as boxes over the top-left of panel 1's image", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	expect(comic.panels[0].dialogue).toHaveLength(0);
	const image = await boxOf(viewOf(page, ctx).panelImage(1));
	for (const caption of await boxesOf(page, comic.panels[0].captions)) {
		expectInside(caption, image);
		expect(caption.y + caption.height).toBeLessThanOrEqual(image.y + image.height / 2 + 1);
		expect(caption.x + caption.width).toBeLessThanOrEqual(image.x + image.width / 2 + 1);
	}
});

Then("the speech boxes sit over the bottom half of panel 1's image", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	expect(comic.panels[0].captions).toHaveLength(0);
	const image = await boxOf(viewOf(page, ctx).panelImage(1));
	for (const text of lineTexts(comic)) {
		const box = await boxOf(page.getByText(text));
		expectInside(box, image);
		expect(box.y + 1).toBeGreaterThanOrEqual(image.y + image.height / 2);
	}
});

Then("the captions sit above every speech box, all over panel 1's image", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const image = await boxOf(viewOf(page, ctx).panelImage(1));
	const captions = await boxesOf(page, comic.panels[0].captions);
	for (const text of lineTexts(comic)) {
		const speech = await boxOf(page.getByText(text));
		expectInside(speech, image);
		for (const caption of captions) {
			expectInside(caption, image);
			expect(caption.y + caption.height).toBeLessThanOrEqual(speech.y + 1);
		}
	}
});

// REQ-283-2

Then(
	'panel 2 shows its captions and then its dialogue, in reading order, over a placeholder frame, and no image',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const panel = comic.panels[1];
		expect(panel.image).toBeUndefined();
		const view = viewOf(page, ctx);
		const section = view.panelSection(2);
		await expectPlaceholderFrame(page, view, 2, panel.captions[0]);
		const lastCaption = panel.captions[panel.captions.length - 1];
		const firstLine = panel.dialogue[0].text;
		const captionBox = await boxOf(section.getByText(lastCaption, { exact: true }));
		const speechBox = await boxOf(section.getByText(firstLine));
		expect(captionBox.y + captionBox.height).toBeLessThanOrEqual(speechBox.y + 1);
		// DOM order: every caption precedes every dialogue line.
		const texts = await section.evaluate((el) => el.textContent ?? '');
		expect(texts.indexOf(lastCaption)).toBeLessThan(texts.indexOf(firstLine));
	},
);

// REQ-283-3

const UNKNOWN_LINE = 'Said by someone no longer in the cast';

Given(
	'a line of panel 1 is spoken by a character who is no longer in the comic',
	async ({ page, ctx }) => {
		// No control removes a character, but an imported or older comic can hold such a line.
		const comic = comicFrom(ctx);
		await page.evaluate(
			({ id, text }) => {
				const db = JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}');
				const stored = db.comics.find((c: { id: string }) => c.id === id);
				stored.panels[0].dialogue.push({
					characterId: '00000000-0000-4000-8000-000000000001',
					text,
				});
				localStorage.setItem('comics_db', JSON.stringify(db));
			},
			{ id: comic.id, text: UNKNOWN_LINE },
		);
	},
);

Then(
	'each speech box of a known character starts with the name in bold, with no head crop',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const view = viewOf(page, ctx);
		const section = view.panelSection(1);
		for (const { characterId, text } of comic.panels[0].dialogue) {
			const name = comic.characters.find(({ id }) => id === characterId)?.name;
			expect(name).toBeTruthy();
			const box = section.getByText(text);
			await expect(box.locator('strong, b').first()).toHaveText(String(name));
			const content = ((await box.textContent()) ?? '').trim();
			expect(content.startsWith(String(name))).toBe(true);
			expect(content.endsWith(text)).toBe(true);
		}
		// No head crops: only the cover and panel 1's image.
		await expect(view.images).toHaveCount(2);
	},
);

Then('the line of the missing character shows its text alone', async ({ page, ctx }) => {
	const unknown = viewOf(page, ctx).panelSection(1).getByText(UNKNOWN_LINE);
	await expect(unknown).toBeVisible();
	await expect(unknown.locator('strong, b')).toHaveCount(0);
});

// REQ-283-5

Then(
	'the cover is shaped like a panel, with space below it before the first panel',
	async ({ page, ctx }) => {
		const main = await boxOf(page.getByRole('main'));
		const cover = await boxOf(page.locator('main > .cover img'));
		expect(cover.width).toBeGreaterThanOrEqual(main.width * 0.9);
		expect(cover.height).toBeGreaterThan((page.viewportSize()?.height ?? 0) * 0.8);
		const first = await boxOf(viewOf(page, ctx).panelImage(1));
		expect(first.y).toBeGreaterThan(cover.y + cover.height);
	},
);

const colours = (locator: Locator) =>
	locator.evaluate((element) => {
		const { color, backgroundColor } = getComputedStyle(element);
		return { color, backgroundColor };
	});

Then(
	"the title is a box over the top-left of the cover, in the caption box's colours swapped",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const view = viewOf(page, ctx);
		const cover = await boxOf(page.locator('main > .cover img'));
		const title = await boxOf(view.title);
		expectInside(title, cover);
		expect(title.y + title.height).toBeLessThanOrEqual(cover.y + cover.height / 2 + 1);
		expect(title.x + title.width).toBeLessThanOrEqual(cover.x + cover.width / 2 + 1);
		// Inverted: the title's text colour is a caption box's background, and vice versa.
		const caption = await colours(page.getByText(comic.panels[0].captions[0], { exact: true }));
		const heading = await colours(view.title);
		expect(heading.color).toBe(caption.backgroundColor);
		expect(heading.backgroundColor).toBe(caption.color);
	},
);

When('the comic has no cover and I open the viewer again', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	await deleteCover(page);
	await expect(page.getByRole('button', { name: m.addCover() })).toBeVisible();
	await viewOf(page, ctx).goto();
});

Then(
	'the title box is over a cover-coloured placeholder frame, before the first panel',
	async ({ page, ctx }) => {
		const view = viewOf(page, ctx);
		await expect(page.locator('main > .cover img')).toHaveCount(0);
		const title = await boxOf(view.title);
		const main = await boxOf(view.main);
		const frames = await placeholderFrames(view.main, main.width * 0.9);
		const frame = frames.find(
			(candidate) => candidate.y <= title.y + 1 && candidate.y + candidate.height >= title.y,
		);
		expect(frame).toBeDefined();
		expectInside(title, frame ?? title);
		expect(frame?.hasImage).toBe(false);
		// The cover's placeholder colour is a theme colour.
		expect(frame?.background).toBe(await themeColour(page, '--chart-4'));
		const first = await boxOf(view.panelSection(1));
		expect((frame?.y ?? 0) + (frame?.height ?? 0)).toBeLessThanOrEqual(first.y + 1);
	},
);
