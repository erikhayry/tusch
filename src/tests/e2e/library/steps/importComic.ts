import { expect, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When } from '../../bdd';
import { activePage, exportComicData, importFile, jsonFile, v1ComicFile } from '../../comicFile';
import { createComicWithCover } from '../../coveredComic';
import { gotoHydrated } from '../../gotoHydrated';
import { makeImage } from '../../panelImages';
import { expectSmallCopiesBeside } from '../../smallCopies';
import { ownImageFiles, storedComic, storedComics, storedFiles } from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { LibraryPage } from '../pages/libraryPage';

const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}(\?.*)?$/;

/** Every image file the comic names. */
const sourcesOf = (comic: unknown): string[] =>
	(JSON.stringify(comic).match(/"src":"[^"]*"/g) ?? []).map((pair) => pair.slice(7, -1));

/** Each of the comic's pictures on its page has loaded its file. */
async function coverShows(page: Page) {
	const cover = new WorkspacePage(page).stage.getByRole('img').first();
	await expect(cover).toBeVisible();
	await expect
		.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
}

// Making the file

Given(
	'I made a comic from the article {string} and exported its data',
	async ({ page, ctx, $testInfo }, url: string) => {
		// A comic, its first panel's image and the export, through the UI.
		$testInfo.setTimeout($testInfo.timeout + 30_000);
		ctx.comicUrl = await createComicWithCover(page, ctx, { source: url });
		await makeImage(page, ctx);
		ctx.comic = await storedComic(page, ctx.comicUrl);
		ctx.exported = await exportComicData(page, ctx.comicUrl);
		ctx.filesBefore = await storedFiles(page);
	},
);

Given('I have a Tusch comic file whose comic data is damaged', async ({ ctx }) => {
	const file = v1ComicFile();
	ctx.importFile = jsonFile({ ...file, comic: { ...file.comic, panels: 'not panels' } });
});

Given('I have a Tusch comic file from a newer version of Tusch', async ({ ctx }) => {
	ctx.importFile = jsonFile({ ...v1ComicFile(), version: 2 });
});

Given('I have a comic file the first version of Tusch exported', async ({ ctx }) => {
	ctx.importFile = jsonFile(v1ComicFile(), 'Everything v1 saved.json');
});

Given(
	'I have a Tusch comic file whose setting has every season and every time of day',
	async ({ ctx }) => {
		const file = v1ComicFile();
		const setting = {
			years: [],
			locations: [],
			timeOfDays: ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night'],
			seasons: ['spring', 'summer', 'autumn', 'winter'],
		};
		ctx.importFile = jsonFile({ ...file, comic: { ...file.comic, setting } });
	},
);

Given('I open my library in another browser', async ({ browser, baseURL, ctx }) => {
	const context = await browser.newContext(baseURL === undefined ? {} : { baseURL });
	ctx.another = await context.newPage();
	await gotoHydrated(ctx.another, '/');
});

Given('this browser has no storage space left', async ({ page }) => {
	// A full disk: every OPFS write fails the way the browser reports it. Set for the next
	// page load, which the import step makes.
	await page.addInitScript(() => {
		FileSystemFileHandle.prototype.createWritable = () =>
			Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
	});
	await page.reload();
});

// Importing

When('I import that file from my library', async ({ page, ctx }) => {
	await importFile(activePage(page, ctx), ctx);
});

When("I import a file that isn't a Tusch comic file from my library", async ({ page, ctx }) => {
	ctx.importFile = {
		name: 'notes.json',
		mimeType: 'text/plain',
		buffer: Buffer.from('Remember to buy milk.'),
	};
	await importFile(activePage(page, ctx), ctx);
});

When('I go back to my library', async ({ page, ctx }) => {
	const target = activePage(page, ctx);
	// Leaving before the comic page opens would cancel the import still writing its images.
	await expect(target).toHaveURL(COMIC_ADDRESS);
	ctx.comicUrls = [ctx.comicUrl!, target.url()];
	await new LibraryPage(target).goto();
});

When('I delete the copy from my library', async ({ page, ctx }) => {
	const copyId = new URL(ctx.comicUrls![1]!).pathname.split('/')[2]!;
	const library = new LibraryPage(page);
	const tile = library.tiles.filter({
		has: page.locator(`a[href="/comic/${copyId}"]`),
	});
	await library.delete(tile);
	await expect(library.tiles).toHaveCount(1);
});

// What it made

Then(
	'its comic page opens with the same title, cover, panels and characters, images included',
	async ({ page, ctx }) => {
		const target = activePage(page, ctx);
		await expect(target).toHaveURL(COMIC_ADDRESS);
		const original = ctx.exported!.json.comic;
		const workspace = new WorkspacePage(target);
		await expect(workspace.title).toHaveText(original.title);
		await coverShows(target);
		const imported = await storedComic(target, target.url());
		expect(imported.panels).toHaveLength(original.panels.length);
		expect(imported.characters.map(({ name }) => name)).toEqual(
			original.characters.map(({ name }) => name),
		);
		// Every picture is a file of this browser's own.
		const files = await storedFiles(target);
		expect(sourcesOf(imported)).toHaveLength(sourcesOf(original).length);
		for (const src of sourcesOf(imported)) {
			expect(files).toContain(src);
		}
	},
);

Then(
	'its comic page opens with the title {string} and its cover',
	async ({ page, ctx }, title: string) => {
		const target = activePage(page, ctx);
		await expect(target).toHaveURL(COMIC_ADDRESS);
		await expect(new WorkspacePage(target).title).toHaveText(title);
		await coverShows(target);
		ctx.comicUrl = target.url();
	},
);

Then('my library lists it, also after I reload', async ({ page, ctx }) => {
	const target = activePage(page, ctx);
	await expect(target).toHaveURL(COMIC_ADDRESS);
	const { title } = (await storedComic(target, target.url())) as Comic;
	const library = new LibraryPage(target);
	await library.goto();
	await expect(library.tile(title)).toHaveCount(1);
	await target.reload();
	await expect(library.tile(title)).toHaveCount(1);
});

Then('the original still opens with its cover and panel images', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
	await coverShows(page);
	const original = await storedComic(page, ctx.comicUrl!);
	const files = await storedFiles(page);
	for (const src of sourcesOf(original)) {
		expect(files).toContain(src);
	}
});

Then('I see the error {string}', async ({ page, ctx }, message: string) => {
	const target = activePage(page, ctx);
	await expect(target.getByRole('main').getByRole('alert')).toHaveText(message);
});

Then(
	/^my library still shows "Your comics" with (\d+) next to it(, and no image of the file is saved)?$/,
	async ({ page, ctx }, count: string, noImages: string | undefined) => {
		const library = new LibraryPage(page);
		await expect(page).toHaveURL(/\/$/);
		await expect(library.tiles).toHaveCount(Number(count));
		expect(await storedComics(page)).toHaveLength(Number(count));
		if (noImages) {
			expect(await storedFiles(page)).toEqual(ctx.filesBefore);
		}
	},
);

// REQ-495-3: the setting in Comic details.

Then(
	/^its Cover and settings list the seasons (.*) under "([^"]*)"$/,
	async ({ page, ctx }, seasons: string, heading: string) => {
		await expect(page).toHaveURL(COMIC_ADDRESS);
		const workspace = new WorkspacePage(page, ctx.locale);
		await workspace.openDetails();
		await expect(factOf(page, heading, ctx.locale)).toHaveText(listed(seasons));
	},
);

Then(/^the times (.*) under "([^"]*)"$/, async ({ page, ctx }, times: string, heading: string) => {
	await expect(factOf(page, heading, ctx.locale)).toHaveText(listed(times));
});

/** The value of the Cover and settings fact named `term`. */
const factOf = (page: Page, term: string, locale: Locale | undefined) =>
	new WorkspacePage(page, locale).details
		.getByRole('term')
		.filter({ hasText: new RegExp(`^${term}$`) })
		.locator('xpath=following-sibling::dd[1]');

/** `"A", "B" and "C"` as the list Comic details shows: `A, B, C`. */
const listed = (words: string) =>
	[...words.matchAll(/"([^"]*)"/g)].map(([, word]) => word).join(', ');

// REQ-902-7: the copies are made as the images are imported.

Then(
	"the cover, the panel images and each character's pictures each have a small copy kept beside them",
	async ({ page, ctx }) => {
		const target = activePage(page, ctx);
		await expect(target).toHaveURL(COMIC_ADDRESS);
		const imported = await storedComic(target, new URL(target.url()).pathname);
		await expectSmallCopiesBeside(target, ownImageFiles(imported));
	},
);
