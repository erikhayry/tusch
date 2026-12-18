import { expect } from '@playwright/test';
import { ComicSchema, type Comic } from '#lib/types/comic.ts';
import { Schema } from 'effect';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Given, Then, When } from '../../bdd';
import { exportComicData } from '../../comicFile';
import { activate } from '../../keyboard';
import { loseStoredFile, storedComic } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

const isComic = Schema.is(ComicSchema);

/** Every image file the comic names, in the order it names them. */
const sourcesOf = (comic: unknown): string[] =>
	(JSON.stringify(comic).match(/"src":"[^"]*"/g) ?? []).map((pair) => pair.slice(7, -1));

const exported = (ctx: Ctx) => {
	if (!ctx.exported) {
		throw new Error('Nothing was exported');
	}
	return ctx.exported.json;
};

// REQ-90-1: the menu and the file's name.

When('I open "Share and export" in its workspace', async ({ page, ctx }) => {
	await expect(new WorkspacePage(page).title).toBeVisible();
	expect(new URL(page.url()).pathname).toBe(new URL(ctx.comicUrl!, page.url()).pathname);
	await activate(page, page.getByRole('button', { name: m.shareAndExport(), exact: true }));
});

Then(
	'it has "Back up or move to another browser", which downloads a file',
	async ({ page, ctx }) => {
		const item = page.getByRole('menuitem', { name: m.backUpComic() });
		await expect(item).toBeVisible();
		await expect(item).toContainText(m.backUpComicNote());
		await page.keyboard.press('Escape');
		ctx.exported = await exportComicData(page, ctx.comicUrl!);
	},
);

Then('it saves one file, {string}', async ({ ctx }, name: string) => {
	expect(ctx.exported?.name).toBe(name);
});

// REQ-90-2 and REQ-90-3: what the file holds.

When('I export its data from the comic page', async ({ page, ctx }) => {
	ctx.comic = await storedComic(page, ctx.comicUrl!);
	ctx.exported = await exportComicData(page, ctx.comicUrl!);
});

Then(
	'the file is a {string} version {int} envelope whose comic is valid',
	async ({ ctx }, format: string, version: number) => {
		const file = exported(ctx);
		expect(file.format).toBe(format);
		expect(file.version).toBe(version);
		expect(isComic(file.comic)).toBe(true);
	},
);

Then('its ids, characters, captions and dialogue are the stored ones', async ({ ctx }) => {
	const { comic } = exported(ctx);
	const stored = ctx.comic!;
	expect(comic.id).toBe(stored.id);
	expect(comic.characters.map(({ id, name }) => ({ id, name }))).toEqual(
		stored.characters.map(({ id, name }) => ({ id, name })),
	);
	const words = (each: Comic) =>
		each.panels.map(({ id, captions, dialogue }) => ({ id, captions, dialogue }));
	expect(words(comic)).toEqual(words(stored));
});

Then(
	'every image in it, cover, panels and character crops, is embedded as a data URL',
	async ({ ctx }) => {
		const { comic } = exported(ctx);
		const stored = ctx.comic!;
		expect(comic.cover).toBeDefined();
		expect(comic.panels[0]?.image).toBeDefined();
		expect(comic.characters.some(({ images }) => images.length > 0)).toBe(true);
		// One data URL for each file the stored comic names, and nothing else.
		expect(sourcesOf(comic)).toHaveLength(sourcesOf(stored).length);
		for (const src of sourcesOf(comic)) {
			expect(src).toMatch(/^data:image\/[a-z]+;base64,[A-Za-z0-9+/]+=*$/);
		}
	},
);

Given('the browser has lost its cover files', async ({ page, ctx }) => {
	const { cover } = await storedComic(page, ctx.comicUrl!);
	for (const variant of [cover?.portrait, cover?.landscape]) {
		if (variant) {
			await loseStoredFile(page, variant.src);
		}
	}
});

Given(
	"the browser has lost the first character's head crop from panel 1",
	async ({ page, ctx }) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		const panelId = comic.panels[0]?.id;
		const crop = comic.characters
			.flatMap(({ images }) => images)
			.find((image) => image.panelId === panelId);
		expect(crop, 'panel 1 has a character crop').toBeDefined();
		await loseStoredFile(page, crop!.head.src);
		ctx.lost = crop!.id;
	},
);

Then(
	"the comic has no cover but panel 1 keeps its image, and the file's comic is still valid",
	async ({ ctx }) => {
		const { comic } = exported(ctx);
		expect(isComic(comic)).toBe(true);
		expect(comic.cover).toBeUndefined();
		expect(comic.panels[0]?.image?.portrait?.src).toMatch(/^data:/);
	},
);

Then(
	"that character image is left out, and panel 1 keeps its image, and the file's comic is still valid",
	async ({ ctx }) => {
		const { comic } = exported(ctx);
		expect(isComic(comic)).toBe(true);
		const ids = comic.characters.flatMap(({ images }) => images.map(({ id }) => id));
		expect(ids).not.toContain(ctx.lost);
		expect(comic.panels[0]?.image?.portrait?.src).toMatch(/^data:/);
	},
);
