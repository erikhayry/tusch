import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { imagesFromPanel, storedComic } from '../../../../../../../tests/e2e/createdComic';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { panelImageSrc, storedFiles } from '../../../../../../../tests/e2e/storage';
import { gotoPanel } from '../utils/characterReferences';
import { PanelPage } from '../utils/panelPage';

/** One image panel 1 had: its variants' files and the crops made from it. */
type Shown = {
	src: string;
	files: string[];
	image: unknown;
	crops: { id: string; head: string; full: string }[];
};

const firstPanel = (comic: Comic) => {
	const [panel] = comic.panels;
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel`);
	}
	return panel;
};

/** Every image panel 1 has shown in this scenario, oldest first. */
const history = (ctx: Ctx): Shown[] => {
	ctx.panelImage ??= [];
	return ctx.panelImage as Shown[];
};

/** Record the image panel 1 shows now, and the crops made from it. */
async function record(page: Page, ctx: Ctx) {
	const comic = comicFrom(ctx);
	const panelId = firstPanel(comic).id;
	const stored = await storedComic(page, comic.id);
	const image = stored.panels.find(({ id }) => id === panelId)?.image;
	const src = await panelImageSrc(page, comic.id, panelId);
	expect(src).toBeTruthy();
	const seen = new Set(history(ctx).flatMap(({ crops }) => crops.map(({ id }) => id)));
	history(ctx).push({
		src: src ?? '',
		image,
		files: [image?.portrait?.src, image?.landscape?.src].filter((f): f is string => Boolean(f)),
		crops: imagesFromPanel(stored, panelId)
			.filter(({ id }) => !seen.has(id))
			.map(({ id, head, full }) => ({ id, head: head.src, full: full.src })),
	});
}

async function openPanel1(page: Page, ctx: Ctx) {
	const comic = comicFrom(ctx);
	await gotoPanel(page, comic.id, firstPanel(comic).id);
	await expect(new PanelPage(page).newImage).toBeVisible();
	if (history(ctx).length === 0) {
		await record(page, ctx);
	}
}

/** Generate a new image and wait until it is stored; record it. */
async function replace(page: Page, ctx: Ctx) {
	const comic = comicFrom(ctx);
	const panelPage = new PanelPage(page);
	const before = await panelImageSrc(page, comic.id, firstPanel(comic).id);
	await activate(page, panelPage.replaceImageButton);
	await expect.poll(() => panelImageSrc(page, comic.id, firstPanel(comic).id)).not.toBe(before);
	await expect(panelPage.restoreImageButton).toBeVisible();
	await expect
		.poll(
			async () => imagesFromPanel(await storedComic(page, comic.id), firstPanel(comic).id).length,
		)
		.toBeGreaterThan(history(ctx).at(-1)?.crops.length ?? 0);
	await record(page, ctx);
}

async function restore(page: Page) {
	const panelPage = new PanelPage(page);
	await activate(page, panelPage.restoreImageButton);
	await expect(panelPage.restoreImageButton).toBeHidden();
}

const lineCount = (comic: Comic) => firstPanel(comic).dialogue.length;

// REQ-017, REQ-176-2

Then('panel 1 has no image and offers {string}', async ({ page, ctx }, add: string) => {
	expect(add).toBe(m.addImage());
	const comic = comicFrom(ctx);
	const panelPage = new PanelPage(page);
	await expect(panelPage.newImage).toBeHidden();
	await expect(panelPage.createImageButton).toBeVisible();
	await expect.poll(() => panelImageSrc(page, comic.id, firstPanel(comic).id)).toBeUndefined();
});

Then(
	'focus is on {string}, and pressing Enter there makes a new image',
	async ({ page }, add: string) => {
		expect(add).toBe(m.addImage());
		const panelPage = new PanelPage(page);
		await expect(panelPage.createImageButton).toBeFocused();
		// Enter with no Tab first proves the focus is real.
		await page.keyboard.press('Enter');
		await expect(panelPage.newImage).toBeVisible();
	},
);

// REQ-048

Then('it offers no {string}', async ({ page, ctx }, restoreName: string) => {
	expect(restoreName).toBe(m.restorePreviousImage());
	await openPanel1(page, ctx);
	await expect(new PanelPage(page).restoreImageButton).toBeHidden();
});

When('I replace its image and reload the page', async ({ page, ctx }) => {
	await openPanel1(page, ctx);
	await replace(page, ctx);
	await page.reload();
});

Then('it offers {string}', async ({ page }, restoreName: string) => {
	expect(restoreName).toBe(m.restorePreviousImage());
	const panelPage = new PanelPage(page);
	await expect(panelPage.newImage).toBeVisible();
	await expect(panelPage.restoreImageButton).toBeVisible();
});

When('I replace its image again and restore the previous image', async ({ page, ctx }) => {
	await replace(page, ctx);
	await restore(page);
});

Then(
	'the image from before the last replacement is back with both its variants, and nothing is left to restore',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const shown = history(ctx);
		const back = shown.at(-2);
		expect(shown).toHaveLength(3);
		await expect.poll(() => panelImageSrc(page, comic.id, firstPanel(comic).id)).toBe(back?.src);
		const image = (await storedComic(page, comic.id)).panels[0]?.image;
		expect(image).toEqual(back?.image);
		expect(image?.portrait && image?.landscape).toBeTruthy();
		await expect(new PanelPage(page).restoreImageButton).toBeHidden();
	},
);

Then('the files of the other two images are deleted', async ({ page, ctx }) => {
	const [first, , last] = history(ctx);
	const gone = [...(first?.files ?? []), ...(last?.files ?? [])];
	expect(gone.length).toBeGreaterThanOrEqual(4);
	await expect
		.poll(async () => {
			const files = await storedFiles(page);
			return gone.filter((name) => files.includes(name));
		})
		.toEqual([]);
	expect(await storedFiles(page)).toEqual(expect.arrayContaining(history(ctx)[1]?.files ?? []));
});

// REQ-176-1, REQ-049

When('I open panel 1, replace its image and restore the previous image', async ({ page, ctx }) => {
	await openPanel1(page, ctx);
	await replace(page, ctx);
	await restore(page);
});

Then(
	'the first image is back and focus is on {string}',
	async ({ page, ctx }, generate: string) => {
		expect(generate).toBe(m.generateNewImage());
		const comic = comicFrom(ctx);
		await expect
			.poll(() => panelImageSrc(page, comic.id, firstPanel(comic).id))
			.toBe(history(ctx)[0]?.src);
		await expect(new PanelPage(page).replaceImageButton).toBeFocused();
	},
);

const sortedIds = (crops: { id: string }[]) =>
	crops.map(({ id }) => id).sort((a, b) => a.localeCompare(b));

Then(
	"panel 1's crops are the first image's again, the replaced image's crop files are deleted, and every line shows a head",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const [first, replaced] = history(ctx);
		expect(first?.crops.length).toBeGreaterThan(0);
		expect(replaced?.crops.length).toBeGreaterThan(0);
		await expect
			.poll(async () =>
				sortedIds(imagesFromPanel(await storedComic(page, comic.id), firstPanel(comic).id)),
			)
			.toEqual(sortedIds(first?.crops ?? []));
		const files = await storedFiles(page);
		for (const crop of replaced?.crops ?? []) {
			expect(files).not.toContain(crop.head);
			expect(files).not.toContain(crop.full);
		}
		for (const crop of first?.crops ?? []) {
			expect(files).toContain(crop.head);
			expect(files).toContain(crop.full);
		}
		await expect(new PanelPage(page).dialogueCharacterImage).toHaveCount(lineCount(comic));
	},
);

// REQ-162-1

When('I open panel 1 and replace its image', async ({ page, ctx }) => {
	await PanelPage.recordImageFileNames(page);
	await openPanel1(page, ctx);
	await replace(page, ctx);
});

Then('every head next to a line is a crop from the new image', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const heads = (history(ctx).at(-1)?.crops ?? []).map(({ head }) => head);
	expect(heads.length).toBeGreaterThan(0);
	const panelPage = new PanelPage(page);
	await expect(panelPage.dialogueCharacterImage).toHaveCount(lineCount(comic));
	await expect
		.poll(async () => {
			const shown = await panelPage.dialogueCharacterImageFileNames();
			return shown.length > 0 && shown.every((name) => heads.includes(name));
		})
		.toBe(true);
});
