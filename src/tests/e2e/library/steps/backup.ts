// A backup of the whole library (#290): made in Settings, read by the Library's Import.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activePage } from '../../comicFile';
import { createComicWithCover } from '../../coveredComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { ownImageFiles, storedComics, storedFiles } from '../../storage';
import { LibraryPage } from '../pages/libraryPage';

const ARTICLE = 'https://example.com/article';

type Backup = { readonly count: number; readonly comics: { readonly comic: Comic }[] };

const read = (ctx: Ctx): Backup => JSON.parse(ctx.importFile!.buffer.toString());

/** Makes the backup in Settings, by keyboard, and keeps it as the file to import. */
async function backUp(page: Page, ctx: Ctx) {
	const settings = new SettingsPage(page);
	await settings.goto();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		activate(page, settings.backUpButton),
	]);
	const chunks: Buffer[] = [];
	for await (const chunk of await download.createReadStream()) {
		chunks.push(Buffer.from(chunk));
	}
	ctx.importFile = {
		name: download.suggestedFilename(),
		mimeType: 'application/json',
		buffer: Buffer.concat(chunks),
	};
}

Given('I have a backup of my library with two comics', async ({ page, ctx, $testInfo }) => {
	$testInfo.setTimeout($testInfo.timeout + 30_000);
	await createComicWithCover(page, ctx, { source: ARTICLE });
	await createComicWithCover(page, ctx, { source: ARTICLE });
	await backUp(page, ctx);
});

Given(
	'I have a backup of my library with two comics, and one of them is damaged',
	async ({ page, ctx, $testInfo }) => {
		$testInfo.setTimeout($testInfo.timeout + 30_000);
		await createComicWithCover(page, ctx, { source: ARTICLE });
		await createComicWithCover(page, ctx, { source: ARTICLE });
		await backUp(page, ctx);
		// Each comic is a line of its own: cut the first one short, as a bad copy would.
		const [head, first, ...rest] = ctx.importFile!.buffer.toString().split('\n');
		ctx.survivor = (JSON.parse(rest[0]!.replace(/,$/, '')) as Backup['comics'][number]).comic;
		ctx.importFile!.buffer = Buffer.from([head, `${first!.slice(0, 40)}`, ...rest].join('\n'));
	},
);

Given(
	'one of them is a later version in the backup, called {string}',
	async ({ ctx }, title: string) => {
		const lines = ctx.importFile!.buffer.toString().split('\n');
		const [head, first, ...rest] = lines;
		const file = JSON.parse(first!.replace(/,$/, '')) as Backup['comics'][number];
		const later = {
			...file,
			comic: { ...file.comic, title, editedAt: (file.comic.editedAt ?? 0) + 60_000 },
		};
		ctx.importFile!.buffer = Buffer.from([head, `${JSON.stringify(later)},`, ...rest].join('\n'));
	},
);

Given(
	'I open my library in another browser, which has space for one of them',
	async ({ browser, baseURL, ctx }) => {
		const context = await browser.newContext(baseURL === undefined ? {} : { baseURL });
		const [first] = read(ctx).comics;
		// Its own files, and a small copy beside each.
		const room = (JSON.stringify(first).match(/"src":"data:/g) ?? []).length * 2;
		await context.addInitScript((files) => {
			const write = FileSystemFileHandle.prototype.createWritable;
			let left = files;
			FileSystemFileHandle.prototype.createWritable = function (...args) {
				left -= 1;
				return left >= 0
					? write.apply(this, args)
					: Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
			};
		}, room);
		ctx.another = await context.newPage();
		await gotoHydrated(ctx.another, '/');
	},
);

When('I choose "Back up all comics" in Settings', async ({ page, ctx }) => {
	await backUp(page, ctx);
});

Then(
	"I get one file named with today's date, holding both comics with all their images",
	async ({ page, ctx }) => {
		// Swedish writes a date as 2026-12-04, in the browser's own time zone.
		const today = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE').format());
		expect(ctx.importFile!.name).toBe(`Tusch backup ${today}.json`);
		const { count, comics } = read(ctx);
		const mine = await storedComics(page);
		expect(count).toBe(2);
		expect(comics.map(({ comic }) => comic.id)).toEqual(mine.map(({ id }) => id));
		for (const [index, { comic }] of comics.entries()) {
			const sources = JSON.stringify(comic).match(/"src":"[^"]{5}/g) ?? [];
			expect(sources.every((source) => source.endsWith('data:'))).toBe(true);
			expect(sources).toHaveLength((JSON.stringify(mine[index]).match(/"src":/g) ?? []).length);
		}
	},
);

const statusOf = (page: Page) => page.getByRole('main').getByRole('status');

/** Every comic of the backup is on the shelf, its cover drawn. */
async function listsBoth(page: Page) {
	const library = new LibraryPage(page);
	await expect(library.tiles).toHaveCount(2);
	const files = await storedFiles(page);
	for (const comic of await storedComics(page)) {
		for (const file of ownImageFiles(comic)) {
			expect(files).toContain(file);
		}
	}
	for (const cover of await library.tiles.locator('img').all()) {
		await cover.scrollIntoViewIfNeeded();
		await expect
			.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
			.toBeGreaterThan(0);
	}
}

Then(
	'I see {string}, and my library lists both comics with their covers',
	async ({ page, ctx }, words: string) => {
		const target = activePage(page, ctx);
		await expect(statusOf(target)).toHaveText(words);
		await listsBoth(target);
	},
);

Then('I see {string} and {string}', async ({ page, ctx }, added: string, damaged: string) => {
	const target = activePage(page, ctx);
	await expect(statusOf(target)).toHaveText(added);
	await expect(target.getByRole('main').getByRole('alert')).toHaveText(damaged);
});

Then('my library lists the other comic with its cover', async ({ page, ctx }) => {
	const target = activePage(page, ctx);
	const library = new LibraryPage(target);
	await expect(library.tiles).toHaveCount(1);
	await expect(library.tile(ctx.survivor!.title)).toHaveCount(1);
	const cover = library.tiles.locator('img').first();
	await cover.scrollIntoViewIfNeeded();
	await expect
		.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
});

Then('they are still there after I reload', async ({ page, ctx }) => {
	const target = activePage(page, ctx);
	await target.reload();
	await listsBoth(target);
});

Then('I see "Your library already has every comic in this backup."', async ({ page, ctx }) => {
	await expect(statusOf(activePage(page, ctx))).toHaveText(m.backupHadAll());
});

Then(
	'I see {string}, and my library has {string} beside the two I had',
	async ({ page }, words: string, title: string) => {
		await expect(statusOf(page)).toHaveText(words);
		const library = new LibraryPage(page);
		await expect(library.tiles).toHaveCount(3);
		await expect(library.tile(title)).toHaveCount(1);
	},
);

Then(
	"I see {string}, and that there isn't enough space for the rest of the backup",
	async ({ page, ctx }, words: string) => {
		const target = activePage(page, ctx);
		await expect(statusOf(target)).toHaveText(words);
		await expect(target.getByRole('main').getByRole('alert')).toHaveText(m.backupNoStorage());
		await expect(new LibraryPage(target).tiles).toHaveCount(1);
	},
);

Then('"Back up all comics" is dimmed, and says why', async ({ page }) => {
	const swedish = (await page.evaluate(() => document.documentElement.lang)).startsWith('sv');
	const locale = swedish ? 'sv-se' : 'en';
	const settings = new SettingsPage(page, locale);
	await expect(settings.backUpButton).toHaveAttribute('aria-disabled', 'true');
	await expect(settings.backUpButton).toHaveAccessibleDescription(
		m.backUpLibraryEmpty({}, { locale }),
	);
});
