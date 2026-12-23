// The downloaded file and printing (docs/v2/ux-proposal.md, "Share and export menu";
// REQ-88, REQ-89, REQ-417-6, REQ-418-1, REQ-419-7, REQ-459-6, REQ-482-2, REQ-498-6,
// REQ-540-5). A file opens in the same tab, offline, so the Reader's own checks read it too.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { createComic } from '../../createdComic';
import { storedExamples } from '../../examples';
import { gotoHydrated } from '../../gotoHydrated';
import { comicOf, stored } from '../../panelImages';
import { loseStoredFiles, storeComics } from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import {
	A4,
	A4_LANDSCAPE,
	downloadFile,
	loadedImages,
	openFile,
	type DownloadPlace,
	type SavedFile,
} from '../downloadedFile';
import { boxOf, expectInside, LANDSCAPE, PORTRAIT, ReaderPage } from '../pages/readerPage';
import { tokenColour } from '../reading';

/** How long opening and saving an example comic may add to a scenario. */
const EXAMPLE_TIME = 15_000;

/** What a step saved or saw, by tab, for the steps after it. */
const SAVED = new WeakMap<Page, SavedFile>();
const SCHEMES = new WeakMap<Page, { background: string; paper: string }[]>();

const readerOf = (page: Page, ctx: Ctx) => new ReaderPage(page, comicOf(ctx));

/** Opens the Reader, waits for its pictures and keeps the comic for later steps. */
async function openReader(page: Page, ctx: Ctx, viewport = LANDSCAPE) {
	await page.setViewportSize(viewport);
	const reader = await readerOf(page, ctx).goto();
	await reader.imagesLoaded();
	ctx.comic = await stored(page, ctx);
	return reader;
}

/** Saves the comic from the Reader's bar and opens the file in this tab, offline. */
async function downloadAndOpen(page: Page, ctx: Ctx, viewport = LANDSCAPE) {
	const file = await downloadFile(await openReader(page, ctx));
	SAVED.set(page, file);
	await openFile(page, file, viewport);
	return file;
}

const savedFile = (page: Page) => {
	const file = SAVED.get(page);
	expect(file, 'a file was downloaded').toBeDefined();
	return file!;
};

const comicIn = (ctx: Ctx): Comic => {
	expect(ctx.comic, 'the comic was read').toBeDefined();
	return ctx.comic!;
};

/** What a reader of the file must never see: the comic's editing data (REQ-87-3, REQ-88-2). */
const editingData = (comic: Comic) =>
	[
		...comic.panels.map(({ visualDescription }) => visualDescription),
		...comic.characters.flatMap(({ look, description }) => [look, description?.masterVisualPrompt]),
		comic.source,
		comic.story,
		comic.customStyle,
	].filter((value): value is string => value !== undefined && value.trim() !== '');

// Making the comic

Given(/^I made a comic titled "(.*)"$/, async ({ page, ctx }, title: string) => {
	// An empty title is the AI's answer, since a user can't save one (REQ-398).
	ctx.comicUrl = await createComic(
		page,
		title === ''
			? { source: 'https://example.com/article', instructions: 'mock-error:empty-title' }
			: undefined,
	);
	if (title !== '') {
		const workspace = new WorkspacePage(page);
		await workspace.rename(title);
		await expect(workspace.title).toHaveText(title);
	}
});

Given('the browser has lost its image files', async ({ page }) => {
	await loseStoredFiles(page);
});

// Downloading (REQ-88)

Then(
	/^its bar and its end card each have "([^"]*)", and the viewer has no form and no button but "([^"]*)"$/,
	async ({ page, ctx }, download: string, only: string) => {
		const reader = readerOf(page, ctx);
		for (const scope of [reader.bar, reader.endCard]) {
			await expect(scope.getByRole('button', { name: download, exact: true })).toHaveCount(1);
		}
		await expect(page.locator('form')).toHaveCount(0);
		for (const button of await page.getByRole('button').all()) {
			await expect(button).toHaveAccessibleName(only);
		}
	},
);

Then('both save the same file, {string}', async ({ page, ctx }, name: string) => {
	const reader = readerOf(page, ctx);
	const files: SavedFile[] = [];
	for (const place of ['bar', 'end'] satisfies DownloadPlace[]) {
		files.push(await downloadFile(reader, place));
	}
	expect(files.map((file) => file.name)).toEqual([name, name]);
	expect(files[0]!.html).toBe(files[1]!.html);
});

When('I download it and open the file with no network', async ({ page, ctx }) => {
	await downloadAndOpen(page, ctx);
});

When('I download the comic and open the file on a landscape screen', async ({ page, ctx }) => {
	await downloadAndOpen(page, ctx);
});

When('I download the comic and open the file on a phone', async ({ page, ctx }) => {
	await downloadAndOpen(page, ctx, PORTRAIT);
});

Then(
	'the file shows the title and every panel with its heading, captions and dialogue',
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		const reader = readerOf(page, ctx);
		await expect(reader.title).toHaveText(
			comic.title.trim() === '' ? m.untitledComic() : comic.title,
		);
		for (const [index, panel] of comic.panels.entries()) {
			const section = reader.panelSection(index + 1);
			await expect(section).toHaveCount(1);
			for (const text of [...panel.captions, ...panel.dialogue.map(({ text }) => text)]) {
				await expect(section.getByText(text, { exact: false }).first()).toBeVisible();
			}
		}
	},
);

Then('its images are embedded as data URLs and its CSS is inlined', async ({ page }) => {
	const { html } = savedFile(page);
	expect(html).not.toMatch(/<link\b/i);
	expect(html).toMatch(/<style>/);
	expect(await loadedImages(page)).toBeGreaterThan(0);
	const sources = await page
		.locator('img, source')
		.evaluateAll((all) =>
			all.map((el) => el.getAttribute('src') ?? el.getAttribute('srcset') ?? ''),
		);
	expect(sources.every((src) => src.startsWith('data:'))).toBe(true);
});

Then('it has no script, form, button, link or editing data', async ({ page, ctx }) => {
	const { html } = savedFile(page);
	expect(html).not.toMatch(/<script\b/i);
	for (const role of ['form', 'button', 'link'] as const) {
		await expect(page.getByRole(role)).toHaveCount(0);
	}
	for (const value of editingData(comicIn(ctx))) {
		expect(html).not.toContain(value);
	}
});

/** The page's background, and the paper colour it should be, in a colour scheme. */
async function backgroundIn(page: Page, colorScheme: 'light' | 'dark') {
	await page.emulateMedia({ colorScheme });
	const background = await page
		.locator('body')
		.evaluate((body) => getComputedStyle(body).backgroundColor);
	return { background, paper: await tokenColour(page, '--paper') };
}

Then('it follows the colour scheme of whoever opens it', async ({ page }) => {
	const light = await backgroundIn(page, 'light');
	const dark = await backgroundIn(page, 'dark');
	expect([light.background, dark.background]).toEqual([light.paper, dark.paper]);
	expect(light.background).not.toBe(dark.background);
});

Then(
	'an example comic from an earlier visit downloads with its bundled images embedded',
	async ({ page }) => {
		// A second comic to open and save, after the first: more than one comic's time.
		test.info().setTimeout(test.info().timeout + EXAMPLE_TIME);
		await page.context().setOffline(false);
		// Changed, as a kept one must be: an example nobody changed is dropped (REQ-326-2).
		const [example] = storedExamples('The keepers');
		await gotoHydrated(page, '/');
		await storeComics(page, [example]);
		const reader = await new ReaderPage(page, `/comic/${example!.id}`).goto();
		await reader.imagesLoaded();
		const file = await downloadFile(reader);
		await openFile(page, file);
		expect(await loadedImages(page)).toBeGreaterThan(0);
		expect(file.html).not.toMatch(/src="\//);
	},
);

/** Which way the picture's shown image is, from the file the browser picked. */
const orientationOf = (page: Page, ctx: Ctx) =>
	readerOf(page, ctx)
		.panelImage(1)
		.evaluate((img: HTMLImageElement) =>
			img.naturalWidth > img.naturalHeight ? 'landscape' : 'portrait',
		);

Then(
	/^panel 1 shows the (landscape|portrait) image on a landscape screen and the (landscape|portrait) image on a portrait one$/,
	async ({ page, ctx }, onLandscape: string, onPortrait: string) => {
		await loadedImages(page);
		await expect.poll(() => orientationOf(page, ctx)).toBe(onLandscape);
		await page.setViewportSize(PORTRAIT);
		await expect.poll(() => orientationOf(page, ctx)).toBe(onPortrait);
	},
);

Then('it has no image', async ({ page }) => {
	await expect(page.locator('img')).toHaveCount(0);
});

// Printing (REQ-89, REQ-418-1)

/** Opens the comic as printed: the Reader, or its saved file, on an A4 page in print media. */
async function openPrinted(page: Page, ctx: Ctx, target: string, viewport = A4) {
	if (target.includes('downloaded file')) {
		await downloadAndOpen(page, ctx, viewport);
	} else {
		await openReader(page, ctx, viewport);
	}
	await page.emulateMedia({ media: 'print' });
}

When(
	/^I print (the viewer|the downloaded file)( on a landscape page)?$/,
	async ({ page, ctx }, target: string, landscape: string | undefined) => {
		await openPrinted(page, ctx, target, landscape ? A4_LANDSCAPE : A4);
	},
);

When(
	/^I open it in (the printed viewer|the printed downloaded file|the downloaded file on screen)$/,
	async ({ page, ctx }, where: string) => {
		if (where.startsWith('the printed')) {
			await openPrinted(page, ctx, where);
		} else {
			await downloadAndOpen(page, ctx);
		}
	},
);

const styleOf = (page: Page, ctx: Ctx, number: number | 'cover') =>
	(number === 'cover'
		? readerOf(page, ctx).cover.locator('xpath=..')
		: readerOf(page, ctx).panelSection(number)
	).evaluate((element) => {
		const style = getComputedStyle(element);
		// A panel starts a new page through the page of the comic it is on (REQ-496-7).
		const page = element.parentElement && getComputedStyle(element.parentElement);
		const before = style.breakBefore === 'page' ? 'page' : (page?.breakBefore ?? style.breakBefore);
		return { inside: style.breakInside, before };
	});

Then(
	'the cover and every panel are kept whole, and each panel starts a new page',
	async ({ page, ctx }) => {
		expect((await styleOf(page, ctx, 'cover')).inside).toBe('avoid');
		for (const number of comicIn(ctx).panels.map((_, index) => index + 1)) {
			expect(await styleOf(page, ctx, number)).toEqual({ inside: 'avoid', before: 'page' });
		}
	},
);

Then(
	"the cover and every panel fit on an A4 page, with panel 1's captions and speech over its image",
	async ({ page, ctx }) => {
		const reader = readerOf(page, ctx);
		expect((await boxOf(reader.cover)).height).toBeLessThanOrEqual(A4.height);
		for (const number of comicIn(ctx).panels.map((_, index) => index + 1)) {
			expect((await boxOf(reader.panelSection(number))).height).toBeLessThanOrEqual(A4.height);
		}
		const image = await boxOf(reader.panelFrame(1));
		const panel = reader.panelSection(1);
		for (const box of [
			...(await reader.captions(panel).all()),
			...(await reader.speech(panel).all()),
		]) {
			expectInside(await boxOf(box), image);
		}
	},
);

Then('the page is white with dark text, and colour contrast passes', async ({ page }) => {
	const body = await page.locator('body').evaluate((element) => ({
		background: getComputedStyle(element).backgroundColor,
		text: getComputedStyle(element).color,
	}));
	expect(body).toEqual({
		background: await tokenColour(page, '--print-paper'),
		text: await tokenColour(page, '--on-print-paper'),
	});
	const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
	expect(violations).toEqual([]);
});

Then('the cover and every panel are outlined frames with no fill', async ({ page, ctx }) => {
	const reader = readerOf(page, ctx);
	const frames = [
		reader.cover,
		...comicIn(ctx).panels.map((_, index) => reader.panelFrame(index + 1)),
	];
	for (const frame of frames) {
		const empty = await frame.locator(':scope > [aria-hidden="true"]').evaluate((element) => {
			const style = getComputedStyle(element);
			return { fill: style.backgroundColor, border: parseFloat(style.borderTopWidth) };
		});
		expect(empty.fill).toBe('rgba(0, 0, 0, 0)');
		expect(empty.border).toBeGreaterThan(0);
	}
});

Then(
	"the header and the ending block's links are hidden, but {string} and the panel count are printed",
	async ({ page, ctx }, end: string) => {
		const reader = readerOf(page, ctx);
		await expect(reader.bar).toBeHidden();
		for (const action of reader.actions(reader.endCard)) {
			await expect(action).toBeHidden();
		}
		await expect(reader.endCard.getByText(end, { exact: true })).toBeVisible();
		const count = comicIn(ctx).panels.length;
		await expect(
			reader.endCard.getByText(count === 1 ? m.panelCountOne() : m.panelCountMany({ count })),
		).toBeVisible();
	},
);

Then('the cover and panel 1 show their portrait images', async ({ page, ctx }) => {
	const reader = readerOf(page, ctx);
	await loadedImages(page);
	for (const image of [reader.coverImage, reader.panelImage(1)]) {
		await expect
			.poll(() =>
				image.evaluate((img: HTMLImageElement) =>
					img.naturalWidth > img.naturalHeight ? 'landscape' : 'portrait',
				),
			)
			.toBe('portrait');
	}
});

Then(
	"each speech bubble shows the speaker's name, a space and then the line",
	async ({ page, ctx }) => {
		const comic = comicIn(ctx);
		const names = new Map(comic.characters.map(({ id, name }) => [id, name]));
		const reader = readerOf(page, ctx);
		const expected = comic.panels.flatMap(({ dialogue }) =>
			dialogue
				.filter(({ characterId }) => names.has(characterId))
				.map(({ characterId, text }) => `${names.get(characterId)} ${text}`),
		);
		expect(expected.length).toBeGreaterThan(0);
		const shown = await reader.speech().evaluateAll((all) => all.map((li) => li.textContent));
		expect(shown).toEqual(expected);
	},
);

Then("the name and the line don't touch", async ({ page, ctx }) => {
	const gaps = await readerOf(page, ctx)
		.speech()
		.evaluateAll((all) =>
			all.map((li) => {
				const name = li.querySelector('strong');
				if (!name) {
					return -1;
				}
				// The line's first letter, after the name and the space between them.
				const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
				walker.currentNode = name.lastChild ?? name;
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					const at = node.textContent?.search(/\S/) ?? -1;
					if (at >= 0) {
						const range = document.createRange();
						range.setStart(node, at);
						range.setEnd(node, at + 1);
						const letter = range.getBoundingClientRect();
						const end = name.getBoundingClientRect();
						// On the same line the letter starts after the name; a wrapped line starts below it.
						return letter.top >= end.bottom ? 1 : letter.left - end.right;
					}
				}
				return -1;
			}),
		);
	expect(gaps.length).toBeGreaterThan(0);
	for (const gap of gaps) {
		expect(gap).toBeGreaterThan(0);
	}
});

// Colour scheme (REQ-419-7)

When(
	'I download it and open the file with a light, then a dark colour scheme on my system',
	async ({ page, ctx }) => {
		await downloadAndOpen(page, ctx);
		SCHEMES.set(page, [await backgroundIn(page, 'light'), await backgroundIn(page, 'dark')]);
	},
);

Then('the file is light, then dark', async ({ page }) => {
	const [light, dark] = SCHEMES.get(page) ?? [];
	expect(light?.background).toBe(light?.paper);
	expect(dark?.background).toBe(dark?.paper);
	expect(light?.background).not.toBe(dark?.background);
});

Then('it has no theme control', async ({ page }) => {
	for (const role of ['radiogroup', 'button', 'combobox', 'menu'] as const) {
		await expect(page.getByRole(role)).toHaveCount(0);
	}
});
