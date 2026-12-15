import { m } from '#lib/paraglide/messages.js';
import { ComicSchema, type Comic } from '#lib/types/index.ts';
import { expect } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { pageCount, pageGroup, panelRows } from '../../../../../../tests/e2e/pages';
import { removeStoredFile } from '../../view/test/utils/viewableComic';
import { exportComicData, exportLink, imageSources } from '../utils/exportedComic';
import { owningCard } from '../utils/overview';

/** The exported file's `comic`, which must pass ComicSchema. */
function exportedComic(ctx: { exported?: { json: unknown } }): Comic {
	if (!ctx.exported) {
		throw new Error('No exported file: a step must export the comic first');
	}
	return ComicSchema.parse((ctx.exported.json as { comic: unknown }).comic);
}

// REQ-90-1

Then('its header has an {string} link that downloads a file', async ({ page }, name: string) => {
	expect(name).toBe(m.exportComicData());
	const link = exportLink(page);
	await expect(link).toHaveCount(1);
	await expect(link).toBeVisible();
	await expect(link).toHaveAttribute('download');
});

Then(/^the link saves one file, "(.*)"$/, async ({ page }, fileName: string) => {
	const { fileName: saved } = await exportComicData(page);
	expect(saved).toBe(fileName);
});

// REQ-90-2, REQ-90-3

When('I export its data from the comic page', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	ctx.exported = await exportComicData(page);
});

Then(
	'the file is a {string} version {int} envelope whose comic is valid',
	async ({ ctx }, format: string, version: number) => {
		expect(ctx.exported?.json).toMatchObject({ format, version });
		exportedComic(ctx);
	},
);

Then('its ids, characters, captions and dialogue are the stored ones', async ({ ctx }) => {
	const comic = comicFrom(ctx);
	const exported = exportedComic(ctx);
	expect(exported.id).toBe(comic.id);
	expect(exported.title).toBe(comic.title);
	expect(exported.characters.map(({ id, name }) => ({ id, name }))).toEqual(
		comic.characters.map(({ id, name }) => ({ id, name })),
	);
	expect(exported.panels.map(({ id, captions, dialogue }) => ({ id, captions, dialogue }))).toEqual(
		comic.panels.map(({ id, captions, dialogue }) => ({ id, captions, dialogue })),
	);
});

function expectEveryImageEmbedded(comic: Comic) {
	for (const src of imageSources(comic)) {
		expect(src).toMatch(/^data:image\//);
	}
}

Then(
	'every image in it, cover, panels and character crops, is embedded as a data URL',
	async ({ ctx }) => {
		const comic = comicFrom(ctx);
		expect(comic.cover).toBeDefined();
		expect(comic.characters.some(({ images }) => images.length > 0)).toBe(true);
		const exported = exportedComic(ctx);
		const sources = imageSources(exported);
		expect(sources).toHaveLength(imageSources(comic).length);
		expect(sources.length).toBeGreaterThanOrEqual(3);
		expectEveryImageEmbedded(exported);
	},
);

/** The first character's first stored image, from panel 1. */
function firstCrop(comic: Comic) {
	const character = comic.characters.find(({ images }) => images.length > 0);
	const image = character?.images.find(({ panelId }) => panelId === comic.panels[0]?.id);
	if (!character || !image) {
		throw new Error('the comic has no character crop from panel 1');
	}
	return { character, image };
}

Given(
	/^the browser has lost (its cover files|the first character's head crop from panel 1)$/,
	async ({ page, ctx }, lost: string) => {
		const comic = comicFrom(ctx);
		const files =
			lost === 'its cover files'
				? [comic.cover?.portrait?.src, comic.cover?.landscape?.src]
				: [firstCrop(comic).image.head.src];
		const names = files.filter((src): src is string => Boolean(src));
		expect(names.length).toBeGreaterThan(0);
		for (const name of names) {
			await removeStoredFile(page, name);
		}
	},
);

Then(
	/^(the comic has no cover but panel 1 keeps its image|that character image is left out, and panel 1 keeps its image), and the file's comic is still valid$/,
	async ({ ctx }, result: string) => {
		const exported = exportedComic(ctx);
		expect(exported.panels[0].image).toBeDefined();
		expectEveryImageEmbedded(exported);
		if (result.startsWith('the comic has no cover')) {
			expect(exported.cover).toBeUndefined();
			expect(imageSources(exported).length).toBeGreaterThan(0);
		} else {
			const { character, image } = firstCrop(comicFrom(ctx));
			const kept = exported.characters.find(({ id }) => id === character.id);
			expect(kept).toBeDefined();
			expect(kept?.images.map(({ id }) => id)).not.toContain(image.id);
		}
	},
);

// REQ-374-1

Then(
	'the Pages card says {string} with an {string} button, and no pages',
	async ({ page }, none: string, add: string) => {
		expect([none, add]).toEqual([m.noPanelsYet(), m.addPanel()]);
		await expect(
			page.getByRole('heading', { name: m.pages(), level: 2, exact: true }),
		).toBeVisible();
		expect(await owningCard(page.getByText(none, { exact: true }))).toBe(m.pages());
		await expect(page.getByRole('button', { name: add, exact: true })).toBeVisible();
		await expect(pageCount(page)).toHaveCount(0);
		await expect(panelRows(page)).toHaveCount(0);
	},
);

Then(
	'the new panel shows on page 1 in the Pages card, and {string} and its button are gone, also after a reload',
	async ({ page }, none: string) => {
		expect(none).toBe(m.noPanelsYet());
		for (const reload of [false, true]) {
			if (reload) {
				await page.reload();
			}
			await expect(panelRows(page)).toHaveCount(1);
			await expect(panelRows(page, pageGroup(page, 1))).toHaveCount(1);
			await expect(page.getByRole('button', { name: m.deletePanel({ number: 1 }) })).toBeVisible();
			await expect(page.getByRole('button', { name: m.addPanel(), exact: true })).toHaveCount(0);
			await expect(page.getByText(none, { exact: true })).toHaveCount(0);
		}
	},
);
