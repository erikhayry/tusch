// The boxes over the Reader's pictures: captions, speech and the title (REQ-283).
import { expect, type Locator } from '@playwright/test';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, type Ctx } from '../../bdd';
import { stored } from '../../panelImages';
import { storeComics, storedComics } from '../../storage';
import { boxOf, expectInside, LANDSCAPE, type Box } from '../pages/readerPage';
import { backgroundOf, comicIn, expectEmptyFrame, readerOf, tokenColour } from '../reading';

const COVER_TONE = '--comic-frame-4';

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
