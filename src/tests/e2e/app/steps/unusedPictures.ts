// Pictures no comic uses (#1100): an interrupted save leaves files that Tusch removes when it
// opens, without touching a picture another tab is still saving or anything it couldn't read.
import { expect, type Page } from '@playwright/test';
import { SAVED_STYLES_STORAGE_KEY } from '#lib/features/comics/contracts/saved-style.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { saveStyle } from '../../composer/steps/savedStyles';
import { ComposerPage } from '../../composer/pages/composerPage';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { makeImage, openPanel, panelFiles, startImage } from '../../panelImages';
import { allStoredFiles, storedFiles } from '../../storage';

/** Time for a sweep that starts when the app opens; there is nothing on screen to wait for. */
const SWEEP_TIME = 1_500;

const WORDS = 'moody 90s neon cyberpunk';

/** A comic with a drawn picture, and a saved style, so the second one has a picture to lose. */
async function makeComicAndStyle(page: Page, ctx: Ctx) {
	await saveStyle(page, ctx, WORDS);
	ctx.comicUrl = await createComic(page);
	await makeImage(page, ctx, 1);
}

/** Writes a picture file nothing refers to, as an interrupted save leaves it. */
async function writeLooseFile(page: Page): Promise<string> {
	return page.evaluate(async () => {
		const name = `${crypto.randomUUID()}.webp`;
		const root = await navigator.storage.getDirectory();
		const writable = await (await root.getFileHandle(name, { create: true })).createWritable();
		await writable.write(new Blob([new Uint8Array(64)]));
		await writable.close();
		return name;
	});
}

const expectPictureLoaded = (page: Page, ctx: Ctx) =>
	openPanel(page, ctx, 1).then(async (workspace) => {
		await expect(workspace.image).toBeVisible();
		await expect
			.poll(() => workspace.image.evaluate((img: HTMLImageElement) => img.naturalWidth))
			.toBeGreaterThan(0);
	});

// REQ-1100-1

Given('a comic with a drawn picture', async ({ page, ctx }) => {
	await makeComicAndStyle(page, ctx);
});

Given(
	'the browser holds a picture file that no comic and no saved style uses',
	async ({ page, ctx }) => {
		ctx.loose = await writeLooseFile(page);
		expect(await storedFiles(page)).toContain(ctx.loose);
	},
);

When('I open Tusch', async ({ page }) => {
	await gotoHydrated(page, '/');
	await page.waitForTimeout(SWEEP_TIME);
});

Then('that file is gone', async ({ page, ctx }) => {
	await expect.poll(() => allStoredFiles(page)).not.toContain(ctx.loose);
});

Then("the comic's picture and the saved styles' pictures still show", async ({ page, ctx }) => {
	await expectPictureLoaded(page, ctx);
	const composer = new ComposerPage(page);
	await composer.goto();
	const picture = composer.styleGroup
		.getByRole('radio', { name: ctx.savedStyle?.name ?? '', exact: true })
		.locator('img');
	await expect(picture).toBeVisible();
	await expect
		.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
});

// REQ-1100-2

/**
 * Holds the first full picture's save after its file is complete and before the comic names it,
 * the moment another tab's sweep could take it. A test-only hook (testing.md).
 */
async function holdSave(page: Page) {
	await page.evaluate(() => {
		const original = FileSystemFileHandle.prototype.createWritable;
		let held = false;
		const target = window as unknown as { saveHeld: boolean; letSaveGo: () => void };
		target.saveHeld = false;
		FileSystemFileHandle.prototype.createWritable = async function (
			this: FileSystemFileHandle,
			...args
		) {
			const writable = await original.apply(this, args);
			if (held || this.name.endsWith('.small.webp')) {
				return writable;
			}
			held = true;
			const close = writable.close.bind(writable);
			writable.close = async () => {
				await close();
				target.saveHeld = true;
				await new Promise<void>((go) => {
					target.letSaveGo = go;
				});
			};
			return writable;
		};
	});
}

Given('a picture is being drawn and saved in one tab', async ({ page, ctx }) => {
	ctx.comicUrl = await createComic(page);
	ctx.filesBefore = await panelFiles(page, ctx, 0);
	await holdSave(page);
	await startImage(page, ctx, {});
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { saveHeld: boolean }).saveHeld))
		.toBe(true);
});

When('I open Tusch in another tab', async ({ page, ctx }) => {
	ctx.another = await page.context().newPage();
	await gotoHydrated(ctx.another, '/');
	await ctx.another.waitForTimeout(SWEEP_TIME);
});

Then("the first tab's picture is saved and shows", async ({ page, ctx }) => {
	await page.evaluate(() => (window as unknown as { letSaveGo: () => void }).letSaveGo());
	await expect.poll(() => panelFiles(page, ctx, 0)).not.toEqual(ctx.filesBefore);
	const files = await panelFiles(page, ctx, 0);
	expect(files.length).toBeGreaterThan(0);
	expect(await allStoredFiles(page)).toEqual(expect.arrayContaining(files));
	await expectPictureLoaded(page, ctx);
});

// REQ-1100-3

Given('a comic with a drawn picture and a saved style with a picture', async ({ page, ctx }) => {
	await makeComicAndStyle(page, ctx);
});

Given(
	/^(the saved comics|the saved styles|one saved style) in the browser can't be read$/,
	async ({ page, ctx }, stored: string) => {
		await page.evaluate(
			async ([which, stylesKey]) => {
				if (which === 'the saved comics') {
					localStorage.setItem('comics_db', '{ not json');
				} else if (which === 'the saved styles') {
					localStorage.setItem(stylesKey, '{ not json');
				} else {
					// A style that doesn't decode still names a picture file of its own.
					const name = `${crypto.randomUUID()}.webp`;
					const root = await navigator.storage.getDirectory();
					const writable = await (
						await root.getFileHandle(name, { create: true })
					).createWritable();
					await writable.write(new Blob([new Uint8Array(64)]));
					await writable.close();
					const styles = JSON.parse(localStorage.getItem(stylesKey) ?? '[]');
					styles.push({ id: 'broken', name: '', description: 7, picture: name });
					localStorage.setItem(stylesKey, JSON.stringify(styles));
				}
			},
			[stored, SAVED_STYLES_STORAGE_KEY] as const,
		);
		ctx.filesBefore = await allStoredFiles(page);
		expect(ctx.filesBefore.length).toBeGreaterThan(0);
	},
);

Then('every picture file is still in the browser', async ({ page, ctx }) => {
	expect(await allStoredFiles(page)).toEqual(expect.arrayContaining(ctx.filesBefore ?? []));
});
