// The Reader: the cover and the panels in reading order (docs/v2/ux-proposal.md, "Reader";
// REQ-87-2, REQ-87-4).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { addLandscapeCover, removeWholeCover } from '../../covers';
import { createComic } from '../../createdComic';
import { createComicWithCover } from '../../coveredComic';
import { makeImage, stored } from '../../panelImages';
import { removeAllText } from '../../workspace/steps/panelText';
import { deletePanel } from '../../workspace/steps/panels';
import { type SCREENS, comicIn, expectEmptyFrame, read, readerOf, textsOf } from '../reading';

// Setting up

// As v1 made it: "Portrait and landscape", with both versions of the cover and of panel 1's
// image, so its pictures fill a landscape screen.
Given('I made a comic with a cover and an image for its first panel', async ({ page, ctx }) => {
	await createComicWithCover(page, ctx);
	await addLandscapeCover(page, ctx);
	await makeImage(page, ctx);
});

Given(
	/^I made (a comic with a cover and an image for its first panel|a comic without a cover or panel images|a comic whose panels I all deleted) from the article "([^"]*)"$/,
	async ({ page, ctx }, comic: string, url: string) => {
		await createComicWithCover(page, ctx, { source: url });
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
