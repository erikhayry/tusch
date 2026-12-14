import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../tests/e2e/bdd';
import { confirmDeletion } from '../../../../../../tests/e2e/confirm';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { orientationsOf, variantCaption } from '../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../tests/e2e/storage';

type Variant = 'portrait' | 'landscape';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const createButton = (page: Page, variant: Variant) =>
	button(page, variant === 'portrait' ? m.createPortraitCover() : m.createLandscapeCover());
const removeVariantButton = (page: Page, variant: Variant) =>
	button(page, variant === 'portrait' ? m.removePortraitCover() : m.removeLandscapeCover());

/** The comic page's cover images: its variants share the cover's alt text. */
const coverImages = (page: Page, comic: Comic): Locator =>
	page.getByRole('img', { name: comic.cover?.alt ?? '', exact: true });

async function press(page: Page, target: Locator) {
	await expect(target).toBeVisible();
	await activate(page, target);
}

/** Uncaught errors on the page from now on. */
function recordErrors(page: Page) {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	return errors;
}

/** The portrait cover's file goes, as a delete in another tab would. */
async function losePortraitCoverFile(page: Page, comic: Comic) {
	const src = comic.cover?.portrait?.src;
	expect(src).toBeTruthy();
	await page.evaluate(async (name) => {
		const root = await navigator.storage.getDirectory();
		await root.removeEntry(name);
	}, src ?? '');
}

async function createLandscape(page: Page, comic: Comic) {
	await press(page, createButton(page, 'landscape'));
	await expect.poll(async () => (await storedComic(page, comic.id)).cover?.landscape).toBeDefined();
}

/** A failed read leaves no visible sign: give it time to happen. */
const settle = (page: Page) =>
	page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));

When(
	/^I open its comic page and (look at its cover|create the landscape cover|create the landscape cover and remove the portrait cover|create the landscape cover after the portrait cover's file is gone|open it again after the portrait cover's file is gone)$/,
	async ({ page, ctx }, action: string) => {
		const comic = await storedComic(page, comicFrom(ctx).id);
		ctx.comic = comic;
		await gotoHydrated(page, `/comic/${comic.id}`);
		ctx.filesBefore = await storedFiles(page);
		if (action.endsWith('file is gone')) {
			await losePortraitCoverFile(page, comic);
			ctx.errors = recordErrors(page);
			if (action.startsWith('create')) {
				await press(page, createButton(page, 'landscape'));
			} else {
				await gotoHydrated(page, `/comic/${comic.id}`);
			}
			await settle(page);
			return;
		}
		if (action.startsWith('create')) {
			await createLandscape(page, comic);
		}
		if (action.endsWith('remove the portrait cover')) {
			// Two variants: the per-variant buttons, not "Delete Cover".
			await expect(button(page, m.deleteCover())).toBeHidden();
			await press(page, removeVariantButton(page, 'portrait'));
			await confirmDeletion(page);
		}
	},
);

Then(
	'the portrait cover shows with its {string} caption, and only {string} is offered',
	async ({ page, ctx }, caption: string, create: string) => {
		expect([caption, create]).toEqual([m.portraitImage(), m.createLandscapeCover()]);
		const comic = comicFrom(ctx);
		await expect(coverImages(page, comic)).toHaveCount(1);
		expect(await orientationsOf(coverImages(page, comic))).toEqual(['portrait']);
		await expect(variantCaption(page, 'portrait')).toBeVisible();
		await expect(createButton(page, 'landscape')).toBeVisible();
		await expect(createButton(page, 'portrait')).toBeHidden();
	},
);

Then(
	'both covers show with their captions, the portrait one is the same file as before, and no create button is left',
	async ({ page, ctx }) => {
		const before = comicFrom(ctx);
		await expect(coverImages(page, before)).toHaveCount(2);
		expect(await orientationsOf(coverImages(page, before))).toEqual(['landscape', 'portrait']);
		await expect(variantCaption(page, 'portrait')).toBeVisible();
		await expect(variantCaption(page, 'landscape')).toBeVisible();
		const after = await storedComic(page, before.id);
		expect(after.cover?.portrait?.src).toBe(before.cover?.portrait?.src);
		await expect(createButton(page, 'landscape')).toBeHidden();
		await expect(createButton(page, 'portrait')).toBeHidden();
	},
);

Then(
	'only the landscape cover is left, the portrait file is deleted, and {string} applies',
	async ({ page, ctx }, remove: string) => {
		expect(remove).toBe(m.deleteCover());
		const before = comicFrom(ctx);
		const portraitFile = before.cover?.portrait?.src;
		expect(ctx.filesBefore).toContain(portraitFile);
		await expect(coverImages(page, before)).toHaveCount(1);
		expect(await orientationsOf(coverImages(page, before))).toEqual(['landscape']);
		await expect(variantCaption(page, 'portrait')).toBeHidden();
		await expect.poll(() => storedFiles(page)).not.toContain(portraitFile);
		const after = await storedComic(page, before.id);
		expect(after.cover?.portrait).toBeUndefined();
		expect(after.cover?.landscape).toBeDefined();
		await expect(button(page, remove)).toBeVisible();
		await expect(removeVariantButton(page, 'landscape')).toBeHidden();
	},
);

const errorsOf = (ctx: { errors?: Error[] }) => ctx.errors ?? [];

Then('no landscape cover is made, and the page shows no error', async ({ page, ctx }) => {
	expect(errorsOf(ctx)).toEqual([]);
	expect((await storedComic(page, comicFrom(ctx).id)).cover?.landscape).toBeUndefined();
});

Then('the comic page opens without an error', async ({ page, ctx }) => {
	expect(errorsOf(ctx)).toEqual([]);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
