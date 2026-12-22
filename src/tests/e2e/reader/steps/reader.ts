// The Reader: the cover and the panels in reading order, their shapes and variants, and the
// boxes over them (docs/v2/ux-proposal.md, "Reader"; REQ-87-2, REQ-87-4, REQ-103-5, REQ-280-2,
// REQ-283, REQ-417, REQ-459).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { addLandscapeCover, removeWholeCover } from '../../covers';
import { createComic } from '../../createdComic';
import { comicOf, makeImage, stored } from '../../panelImages';
import { storeComics, storedComics } from '../../storage';
import { removeAllText } from '../../workspace/steps/panelText';
import { deletePanel } from '../../workspace/steps/panels';
import {
	boxOf,
	expectInside,
	LANDSCAPE,
	PORTRAIT,
	ReaderPage,
	type Box,
} from '../pages/readerPage';

/** A phone screen's 9:16, and a picture's share of the screen's height (REQ-417). */
const PHONE_RATIO = 9 / 16;
const PICTURE_SHARE = 0.9;

/** An empty panel's frame colour, cycled by its number, and the cover's (REQ-87-4). */
const PANEL_TONES = ['--comic-frame-1', '--comic-frame-3', '--comic-frame-5'];
const COVER_TONE = '--comic-frame-4';

const SCREENS = { landscape: LANDSCAPE, portrait: PORTRAIT } as const;

const readerOf = (page: Page, ctx: Ctx) => new ReaderPage(page, comicOf(ctx));

async function read(page: Page, ctx: Ctx, screen: keyof typeof SCREENS = 'landscape') {
	await page.setViewportSize(SCREENS[screen]);
	const reader = await readerOf(page, ctx).goto();
	await reader.imagesLoaded();
	ctx.comic = await stored(page, ctx);
	return reader;
}

const comicIn = (ctx: Ctx) => {
	expect(ctx.comic, 'the comic was read').toBeDefined();
	return ctx.comic!;
};

/** The texts a reader reads in a panel: its captions, then each line. */
const textsOf = ({ captions, dialogue }: Comic['panels'][number]) => [
	...captions,
	...dialogue.map(({ text }) => text),
];

/** A colour token as the browser computes it, so `oklch()` values compare as strings. */
export const tokenColour = (page: Page, token: string) =>
	page.evaluate((name) => {
		const probe = document.body.appendChild(document.createElement('div'));
		probe.style.backgroundColor = `var(${name})`;
		const colour = getComputedStyle(probe).backgroundColor;
		probe.remove();
		return colour;
	}, token);

const backgroundOf = (locator: Locator) =>
	locator.evaluate((element) => getComputedStyle(element).backgroundColor);

// Setting up

// As v1 made it: "Portrait and landscape", with both versions of the cover and of panel 1's
// image, so its pictures fill a landscape screen.
Given('I made a comic with a cover and an image for its first panel', async ({ page, ctx }) => {
	ctx.comicUrl = await createComic(page);
	await addLandscapeCover(page, ctx);
	await makeImage(page, ctx);
});

Given(
	/^I made (a comic with a cover and an image for its first panel|a comic without a cover or panel images|a comic whose panels I all deleted) from the article "([^"]*)"$/,
	async ({ page, ctx }, comic: string, url: string) => {
		ctx.comicUrl = await createComic(page, { source: url });
		await addLandscapeCover(page, ctx);
		if (comic.includes('an image for its first panel')) {
			await makeImage(page, ctx);
		} else if (comic.includes('without a cover')) {
			await removeWholeCover(page, ctx);
		} else {
			while ((await stored(page, ctx)).panels.length > 0) {
				await deletePanel(page, ctx, 1);
			}
		}
	},
);

Given(
	"I created the first panel's image, but only the portrait image was made",
	async ({ page, ctx }) => {
		// The comic asks for both, and the mock makes no landscape image (docs/rules/testing.md).
		await addLandscapeCover(page, ctx);
		await makeImage(page, ctx, 1, 'mock-error:no-landscape', false);
		const image = (await stored(page, ctx)).panels[0]?.image;
		expect([image?.portrait !== undefined, image?.landscape !== undefined]).toEqual([true, false]);
	},
);

Given(
	/^its cover has (a portrait and a landscape variant|only a portrait variant)$/,
	async ({ page, ctx }, cover: string) => {
		// A new comic is portrait only (#636): its cover has the portrait variant alone.
		if (cover.startsWith('a portrait and')) {
			await addLandscapeCover(page, ctx);
		}
		const made = (await stored(page, ctx)).cover;
		expect(made?.portrait).toBeDefined();
		expect(made?.landscape !== undefined).toBe(cover.startsWith('a portrait and'));
	},
);

Given(
	/^panel 1 has (only captions|only dialogue|captions and dialogue)$/,
	async ({ page, ctx }, text: string) => {
		const [panel] = (await stored(page, ctx)).panels;
		expect(panel?.captions.length).toBeGreaterThan(0);
		expect(panel?.dialogue.length).toBeGreaterThan(0);
		if (text === 'only captions') {
			await removeAllText(page, ctx, 'line');
		} else if (text === 'only dialogue') {
			await removeAllText(page, ctx, 'caption');
		}
	},
);

const UNKNOWN_LINE = 'Said by someone no longer in the comic';

Given(
	'a line of panel 1 is spoken by a character who is no longer in the comic',
	async ({ page, ctx }) => {
		// No control removes a character, but a comic saved by v1 can hold such a line.
		const comic = await stored(page, ctx);
		const comics = (await storedComics(page)).map((saved) =>
			saved.id === comic.id
				? {
						...comic,
						panels: comic.panels.map((panel, index) =>
							index === 0
								? {
										...panel,
										dialogue: [
											...panel.dialogue,
											{ characterId: '00000000-0000-4000-8000-000000000001', text: UNKNOWN_LINE },
										],
									}
								: panel,
						),
					}
				: saved,
		);
		await storeComics(page, comics);
	},
);

// Reading

When('I open the viewer', async ({ page, ctx }) => {
	await read(page, ctx);
});

When(
	/^I open the viewer on a (landscape|portrait) screen$/,
	async ({ page, ctx }, screen: string) => {
		await read(page, ctx, screen as keyof typeof SCREENS);
	},
);

When('I read the comic on a landscape screen', async ({ page, ctx }) => {
	await read(page, ctx);
});

When('I read the comic on a landscape screen in the dark scheme', async ({ page, ctx }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await read(page, ctx);
});

When('I read the comic on a phone', async ({ page, ctx }) => {
	await read(page, ctx, 'portrait');
});

When(/^I read (?:it|the comic)$/, async ({ page, ctx }) => {
	await read(page, ctx);
});

When('the comic has no cover and I open the viewer again', async ({ page, ctx }) => {
	await removeWholeCover(page, ctx);
	await read(page, ctx);
});

// What it shows (REQ-87-2, REQ-87-4)

Then("the comic's title is its only h1, over the cover", async ({ page, ctx }) => {
	const comic = comicIn(ctx);
	const reader = readerOf(page, ctx);
	await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
	await expect(reader.title).toHaveText(comic.title);
	await expect(reader.coverImage).toHaveAttribute('alt', comic.cover?.alt ?? '');
});

Then(
	'every panel follows in order, with a hidden {string} heading, its captions and its dialogue',
	async ({ page, ctx }, heading: string) => {
		expect(heading).toBe(m.panelNumber({ number: 0 }).replace('0', '<n>'));
		const comic = comicIn(ctx);
		const reader = readerOf(page, ctx);
		await expect(reader.panelHeadings).toHaveText(
			comic.panels.map((_, index) => m.panelNumber({ number: index + 1 })),
		);
		for (const [index, panel] of comic.panels.entries()) {
			const section = reader.panelSection(index + 1);
			for (const text of textsOf(panel)) {
				await expect(section.getByText(text)).toBeVisible();
			}
			// Visually hidden: it collapses to a pixel at most.
			const box = await reader.panelHeading(index + 1).boundingBox();
			expect(box === null || (box.width <= 1 && box.height <= 1)).toBe(true);
		}
	},
);

Then('panel 1 shows its image', async ({ page, ctx }) => {
	await expect(readerOf(page, ctx).panelImage(1)).toBeVisible();
});

Then(
	'a comic with an empty title reads {string} in the viewer',
	async ({ page, ctx }, untitled: string) => {
		expect(untitled).toBe(m.untitledComic());
		ctx.comicUrl = await createComic(page, {
			source: 'https://example.com/article/mock-error:empty-title',
		});
		expect((await stored(page, ctx)).title).toBe('');
		const reader = await readerOf(page, ctx).goto();
		await expect(reader.title).toHaveText(untitled);
		await expect(page).toHaveTitle(`${untitled} · ${m.tusch()}`);
	},
);

/** Panel `number` has no image: its texts lie over a frame about a screen tall, in its tone. */
async function expectEmptyFrame(page: Page, ctx: Ctx, number: number) {
	const reader = readerOf(page, ctx);
	const panel = comicIn(ctx).panels[number - 1];
	expect(panel?.image).toBeUndefined();
	await expect(reader.panelImage(number)).toHaveCount(0);
	const frame = reader.panelFrame(number);
	const box = await boxOf(frame);
	expect(box.width).toBeGreaterThanOrEqual((await boxOf(reader.main)).width * 0.9);
	expect(box.height).toBeGreaterThan(LANDSCAPE.height * 0.8);
	expect(box.height).toBeLessThan(LANDSCAPE.height);
	const empty = frame.locator('[aria-hidden="true"]').first();
	expect(await backgroundOf(empty)).toBe(
		await tokenColour(page, PANEL_TONES[(number - 1) % PANEL_TONES.length]!),
	);
	for (const text of textsOf(panel!)) {
		expectInside(await boxOf(reader.panelSection(number).getByText(text)), box);
	}
}

Then(
	'panel 2 shows its heading, captions and dialogue over a placeholder frame, and no image',
	async ({ page, ctx }) => {
		const reader = readerOf(page, ctx);
		await expect(reader.panelHeading(2)).toBeAttached();
		// The cover and panel 1's image only.
		await expect(reader.images).toHaveCount(2);
		await expectEmptyFrame(page, ctx, 2);
	},
);

Then(
	'every panel shows its heading, captions and dialogue over a placeholder frame, and no image',
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		const reader = readerOf(page, ctx);
		await expect(reader.panelHeadings).toHaveCount(comic.panels.length);
		await expect(reader.images).toHaveCount(0);
		for (const number of comic.panels.map((_, index) => index + 1)) {
			await expectEmptyFrame(page, ctx, number);
		}
	},
);

Then('only the title and the cover show, with no panel headings', async ({ page, ctx }) => {
	const comic = comicIn(ctx);
	const reader = readerOf(page, ctx);
	expect(comic.panels).toEqual([]);
	await expect(reader.title).toHaveText(comic.title);
	await expect(reader.coverImage).toBeVisible();
	await expect(reader.panelHeadings).toHaveCount(0);
	await expect(reader.images).toHaveCount(1);
});

// The boxes over a picture (REQ-283)

const boxesOf = async (scope: Locator, texts: ReadonlyArray<string>) => {
	const boxes: Box[] = [];
	for (const text of texts) {
		boxes.push(await boxOf(scope.getByText(text)));
	}
	return boxes;
};

const firstPanel = (ctx: Ctx) => {
	const [panel] = comicIn(ctx).panels;
	expect(panel).toBeDefined();
	return panel!;
};

Then("the captions sit as boxes over the top-left of panel 1's image", async ({ page, ctx }) => {
	const panel = firstPanel(ctx);
	expect(panel.dialogue).toHaveLength(0);
	const reader = readerOf(page, ctx);
	const image = await boxOf(reader.panelImage(1));
	for (const caption of await boxesOf(reader.panelSection(1), panel.captions)) {
		expectInside(caption, image);
		expect(caption.y + caption.height).toBeLessThanOrEqual(image.y + image.height / 2 + 1);
		expect(caption.x + caption.width).toBeLessThanOrEqual(image.x + image.width / 2 + 1);
	}
});

Then("the speech boxes sit over the bottom half of panel 1's image", async ({ page, ctx }) => {
	const panel = firstPanel(ctx);
	expect(panel.captions).toHaveLength(0);
	const reader = readerOf(page, ctx);
	const image = await boxOf(reader.panelImage(1));
	for (const line of await boxesOf(reader.speech(reader.panelSection(1)), lineTexts(panel))) {
		expectInside(line, image);
		expect(line.y + 1).toBeGreaterThanOrEqual(image.y + image.height / 2);
	}
});

const lineTexts = (panel: Comic['panels'][number]) => panel.dialogue.map(({ text }) => text);

Then("the captions sit above every speech box, all over panel 1's image", async ({ page, ctx }) => {
	const panel = firstPanel(ctx);
	const reader = readerOf(page, ctx);
	const section = reader.panelSection(1);
	const image = await boxOf(reader.panelImage(1));
	const captions = await boxesOf(section, panel.captions);
	for (const line of await boxesOf(reader.speech(section), lineTexts(panel))) {
		expectInside(line, image);
		for (const caption of captions) {
			expectInside(caption, image);
			expect(caption.y + caption.height).toBeLessThanOrEqual(line.y + 1);
		}
	}
});

Then(
	'panel 2 shows its captions and then its dialogue, in reading order, over a placeholder frame, and no image',
	async ({ page, ctx }) => {
		const panel = comicIn(ctx).panels[1];
		expect(panel?.image).toBeUndefined();
		const reader = readerOf(page, ctx);
		await expectEmptyFrame(page, ctx, 2);
		const section = reader.panelSection(2);
		const last = await boxOf(section.getByText(panel!.captions.at(-1)!));
		const first = await boxOf(reader.speech(section).first());
		expect(last.y + last.height).toBeLessThanOrEqual(first.y + 1);
		// In the order a screen reader reads them: every caption before any line.
		const items = await section.getByRole('listitem').allInnerTexts();
		expect(items.slice(0, panel!.captions.length)).toEqual(panel!.captions);
	},
);

Then(
	'each speech box of a known character starts with the name in bold, with no head crop',
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		const reader = readerOf(page, ctx);
		const section = reader.panelSection(1);
		const known = firstPanel(ctx).dialogue.flatMap(({ characterId, text }) => {
			const name = comic.characters.find(({ id }) => id === characterId)?.name;
			return name === undefined ? [] : [{ name, text }];
		});
		expect(known.length).toBeGreaterThan(0);
		for (const { name, text } of known) {
			const box = reader.speech(section).filter({ hasText: text });
			await expect(box.locator('strong')).toHaveText(name);
			await expect(box).toHaveText(`${name} ${text}`);
		}
		// The cover and panel 1's image: no head crops.
		await expect(reader.images).toHaveCount(2);
	},
);

Then('the line of the missing character shows its text alone', async ({ page, ctx }) => {
	const line = readerOf(page, ctx)
		.panelSection(1)
		.getByRole('listitem')
		.filter({ hasText: UNKNOWN_LINE });
	await expect(line).toHaveText(UNKNOWN_LINE);
	await expect(line.locator('strong')).toHaveCount(0);
});

Then(
	'the cover is shaped like a panel, with space below it before the first panel',
	async ({ page, ctx }) => {
		const reader = readerOf(page, ctx);
		const cover = await boxOf(reader.cover);
		expect(cover.width).toBeGreaterThanOrEqual((await boxOf(reader.main)).width * 0.9);
		expect(cover.height).toBeGreaterThan(LANDSCAPE.height * 0.8);
		const first = await boxOf(reader.panelImage(1));
		expect(first.y).toBeGreaterThan(cover.y + cover.height);
	},
);

const coloursOf = (locator: Locator) =>
	locator.evaluate((element) => {
		const { color, backgroundColor } = getComputedStyle(element);
		return { color, backgroundColor };
	});

Then(
	"the title is a box over the top-left of the cover, in the caption box's colours swapped",
	async ({ page, ctx }) => {
		const reader = readerOf(page, ctx);
		const cover = await boxOf(reader.coverImage);
		const title = await boxOf(reader.title);
		expectInside(title, cover);
		expect(title.y + title.height).toBeLessThanOrEqual(cover.y + cover.height / 2 + 1);
		expect(title.x + title.width).toBeLessThanOrEqual(cover.x + cover.width / 2 + 1);
		const caption = await coloursOf(reader.captions().first());
		const heading = await coloursOf(reader.title);
		expect(heading.color).toBe(caption.backgroundColor);
		expect(heading.backgroundColor).toBe(caption.color);
	},
);

Then(
	'the title box is over a cover-coloured placeholder frame, before the first panel',
	async ({ page, ctx }) => {
		const reader = readerOf(page, ctx);
		await expect(reader.coverImage).toHaveCount(0);
		const frame = await boxOf(reader.cover);
		expectInside(await boxOf(reader.title), frame);
		const empty = reader.cover.locator('[aria-hidden="true"]').first();
		expect(await backgroundOf(empty)).toBe(await tokenColour(page, COVER_TONE));
		expect(frame.y + frame.height).toBeLessThanOrEqual((await boxOf(reader.panelSection(1))).y + 1);
	},
);

// Shapes (REQ-283-4, REQ-417, REQ-459)

async function expectPhoneShapedAndCentred(page: Page, box: Box) {
	const viewport = page.viewportSize();
	const main = await boxOf(page.getByRole('main'));
	expect(box.height).toBeCloseTo((viewport?.height ?? 0) * PICTURE_SHARE, -1);
	expect(box.width / box.height).toBeCloseTo(PHONE_RATIO, 1);
	expect(box.x + box.width / 2).toBeCloseTo(main.x + main.width / 2, -1);
}

async function expectFullWidthAndNearlyScreenTall(page: Page, box: Box) {
	const main = await boxOf(page.getByRole('main'));
	const height = page.viewportSize()?.height ?? 0;
	expect(box.width).toBeGreaterThanOrEqual(main.width * 0.9);
	expect(box.height).toBeGreaterThan(height * 0.8);
	expect(box.height).toBeLessThan(height);
}

/** The first panel's picture box: its image, or its empty frame when it has none. */
const firstPanelBox = (page: Page, ctx: Ctx) => boxOf(readerOf(page, ctx).panelFrame(1));

Then(
	/^the first panel(?:'s empty frame)? is phone-shaped, nearly as tall as the screen and centred$/,
	async ({ page, ctx }) => {
		await expectPhoneShapedAndCentred(page, await firstPanelBox(page, ctx));
	},
);

Then(
	'the first panel is as wide as the reader and nearly as tall as the screen',
	async ({ page, ctx }) => {
		await expectFullWidthAndNearlyScreenTall(page, await firstPanelBox(page, ctx));
	},
);

Then(
	/^the cover(?:'s empty frame)? is phone-shaped, nearly as tall as the screen and centred$/,
	async ({ page, ctx }) => {
		await expectPhoneShapedAndCentred(page, await boxOf(readerOf(page, ctx).cover));
	},
);

Then(
	/^the cover(?:'s empty frame)? is as wide as the reader and nearly as tall as the screen$/,
	async ({ page, ctx }) => {
		await expectFullWidthAndNearlyScreenTall(page, await boxOf(readerOf(page, ctx).cover));
	},
);

Then('the top of the first panel is below it', async ({ page, ctx }) => {
	const reader = readerOf(page, ctx);
	const cover = await boxOf(reader.cover);
	const first = await boxOf(reader.panelSection(1));
	expect(first.y).toBeGreaterThanOrEqual(cover.y + cover.height);
	expect(first.y).toBeLessThan(cover.y + cover.height + 100);
});

Then('the top of the next panel shows below it', async ({ page, ctx }) => {
	const reader = readerOf(page, ctx);
	const first = await firstPanelBox(page, ctx);
	const next = await boxOf(reader.panelSection(2));
	expect(next.y).toBeGreaterThan(first.y + first.height);
	// With the first panel at the top of the screen, the next one starts on that screen.
	expect(next.y).toBeLessThan(first.y + (page.viewportSize()?.height ?? 0));
});

// Variants (REQ-103-5, REQ-280-2)

/** Whether an image's file is landscape, once it has loaded. */
const orientationOf = (image: Locator) =>
	image.evaluate((element) => {
		const { naturalWidth, naturalHeight } = element as HTMLImageElement;
		return naturalWidth === 0 ? null : naturalWidth > naturalHeight ? 'landscape' : 'portrait';
	});

const inPicture = (image: Locator) =>
	image.evaluate((element) => element.parentElement?.tagName === 'PICTURE');

Then(
	/^panel 1 shows its (portrait|landscape) image(, from a picture)?$/,
	async ({ page, ctx }, variant: string, picture: string | undefined) => {
		const image = readerOf(page, ctx).panelImage(1);
		await expect(image).toBeVisible();
		await expect.poll(() => orientationOf(image)).toBe(variant);
		// An optional group that didn't match comes as undefined or ''.
		expect(await inPicture(image)).toBe(Boolean(picture));
	},
);

Then(/^the cover shows its (portrait|landscape) image$/, async ({ page, ctx }, variant: string) => {
	const cover = comicIn(ctx).cover;
	const image = readerOf(page, ctx).coverImage;
	await expect(image).toBeVisible();
	await expect.poll(() => orientationOf(image)).toBe(variant);
	expect(await inPicture(image)).toBe(
		cover?.portrait !== undefined && cover.landscape !== undefined,
	);
});
