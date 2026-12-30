// Image files in the browser (REQ-025, REQ-036): none leak when an image is replaced or a
// comic deleted, a failed image adds none, and a lost file shows the placeholder.
import { expect, type Page } from '@playwright/test';
import type { Comic } from '#lib/types/comic.ts';
import { activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { createComicWithCover } from '../../coveredComic';
import { gotoHydrated } from '../../gotoHydrated';
import { LibraryPage } from '../../library/pages/libraryPage';
import { storedExamples } from '../../examples';
import {
	loseStoredFiles,
	storeComics,
	storedComic,
	storedComics,
	storedFiles,
} from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { filesOf, makeImage, startImage } from '../../panelImages';

/** Bundled with the app, so it shows when storage has lost a file. */
const MISSING_IMAGE = '/missing-image.svg';

const panel1Files = async (page: Page, ctx: Ctx) =>
	filesOf((await storedComic(page, ctx.comicUrl ?? '')).panels[0]?.image);

/** Makes a new image for panel 1 and records the files of each image panel 1 has had. */
async function replacePanel1(page: Page, ctx: Ctx) {
	ctx.imageFiles ??= [await panel1Files(page, ctx)];
	await makeImage(page, ctx);
	ctx.imageFiles.push(await panel1Files(page, ctx));
}

/**
 * Fails the second write of a full image file, after the first was written. A small copy is
 * written after its image and is best effort (#902), so it doesn't count.
 */
async function failSecondWrite(page: Page) {
	await page.evaluate(() => {
		let writes = 0;
		const original = FileSystemFileHandle.prototype.createWritable;
		FileSystemFileHandle.prototype.createWritable = function (this: FileSystemFileHandle, ...args) {
			if (this.name.endsWith('.small.webp')) {
				return original.apply(this, args);
			}
			writes += 1;
			if (writes === 2) {
				return Promise.reject(new Error('Simulated disk failure'));
			}
			return original.apply(this, args);
		};
	});
}

When('I generate a new image for panel 1 twice', async ({ page, ctx }) => {
	await replacePanel1(page, ctx);
	await replacePanel1(page, ctx);
});

When("I replace panel 1's image and delete the comic", async ({ page, ctx }) => {
	await replacePanel1(page, ctx);
	const { title } = await storedComic(page, ctx.comicUrl ?? '');
	const library = new LibraryPage(page);
	await library.goto();
	await library.delete(library.tile(title));
});

When("panel 2's image fails after its first file is written", async ({ page, ctx }) => {
	ctx.filesBefore = await storedFiles(page);
	ctx.before = await storedComics(page);
	await failSecondWrite(page);
	await startImage(page, ctx, {}, 2);
	await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
});

Then(
	"the first image's files are deleted, and the next two images' files are kept",
	async ({ page, ctx }) => {
		const [first = [], ...later] = ctx.imageFiles ?? [];
		expect(first.length).toBeGreaterThan(0);
		const files = await storedFiles(page);
		for (const src of first) {
			expect(files).not.toContain(src);
		}
		for (const src of later.flat()) {
			expect(files).toContain(src);
		}
	},
);

Then('the files of both images are deleted', async ({ page, ctx }) => {
	const files = await storedFiles(page);
	for (const src of (ctx.imageFiles ?? []).flat()) {
		expect(files).not.toContain(src);
	}
});

Then('no file is added, and nothing stored changes', async ({ page, ctx }) => {
	await expect.poll(() => storedFiles(page)).toEqual(ctx.filesBefore);
	expect(await storedComics(page)).toEqual(ctx.before);
});

// REQ-036

Given('I made a comic whose image files the browser lost', async ({ page, ctx }) => {
	await createComicWithCover(page, ctx);
	await makeImage(page, ctx);
	await loseStoredFiles(page);
	// Away from the comic, so the next view reads its images afresh.
	await gotoHydrated(page, '/settings');
});

Then(
	'its image shows the missing-image placeholder, drawn darker in the dark colour scheme',
	async ({ page }) => {
		const placeholder = page.getByRole('main').locator(`img[src="${MISSING_IMAGE}"]`).first();
		await expect(placeholder).toBeVisible();
		await expect(placeholder).toHaveJSProperty('complete', true);
		const light = await placeholder.screenshot();
		await page.emulateMedia({ colorScheme: 'dark' });
		await expect
			.poll(async () => (await placeholder.screenshot()).equals(light), { timeout: 5000 })
			.toBe(false);
	},
);

Then("the comic's card shows the missing-image placeholder", async ({ page }) => {
	const tile = new LibraryPage(page).tiles.first();
	await expect(tile.locator(`img[src="${MISSING_IMAGE}"]`)).toBeVisible();
});

Given('my browser stores an example comic from an earlier visit', async ({ page, ctx }) => {
	// Changed, as a kept one must be: an example nobody changed is dropped (REQ-326-2).
	const [example] = storedExamples('The keepers');
	await storeComics(page, [example]);
	ctx.comicUrl = `/comic/${example?.id}`;
	ctx.before = example;
});

Then("its image is the example's bundled image", async ({ page, ctx }) => {
	const example = ctx.before as Comic;
	const src = example.panels[0]?.image?.portrait?.src ?? '';
	expect(src.startsWith('/')).toBe(true);
	const image = new WorkspacePage(page).image;
	await expect(image).toHaveAttribute('src', src);
	// The src is set before the file loads; under load that takes a moment.
	await expect
		.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
});
