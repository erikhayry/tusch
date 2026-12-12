import { m } from '#lib/paraglide/messages.js';
import { baseLocale, localizeHref, locales } from '#lib/paraglide/runtime.js';
import { ComicSchema } from '#lib/types/index.ts';
import { expect, type Browser, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../tests/e2e/bdd';
import { errorRegion } from '../../../../tests/e2e/aiFailures';
import { confirmDeletion } from '../../../../tests/e2e/confirm';
import { createComic, createCompleteComic, storedComic } from '../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../tests/e2e/gotoHydrated';
import { activate, tabTo } from '../../../../tests/e2e/keyboard';
import { storedComics, storedFileBase64, storedFiles } from '../../../../tests/e2e/storage';
import { exportComicData, imageSources } from '../../comic/[id]/test/utils/exportedComic';
import { LandingPage } from '../utils/landingPage';

type Envelope = { format: string; version: number; comic: Record<string, unknown> };

/** "Another browser" is its own context, so it has none of this one's storage. */
function activePage(page: Page, ctx: Ctx): Page {
	return ctx.another ?? page;
}

function exportedFile(ctx: Ctx) {
	if (!ctx.exported) {
		throw new Error('No exported file: start with "Given I made a comic … and exported its data"');
	}
	return ctx.exported;
}

export function jsonFile(json: unknown) {
	return {
		name: 'comic.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(json)),
	};
}

/** What a user has after exporting: a comic made and exported in a browser of its own. */
export async function exportInFreshBrowser(browser: Browser, baseURL: string | undefined) {
	const context = await browser.newContext({ baseURL });
	try {
		const page = await context.newPage();
		await storedComic(page, await createComic(page));
		return (await exportComicData(page)).json as Envelope;
	} finally {
		await context.close();
	}
}

/** Choose the file in the library's import control, reached by keyboard like any control. */
async function importFile(page: Page, ctx: Ctx) {
	const landingPage = new LandingPage(page);
	// Stay in the language the user chose: the URL decides it.
	const lang = await page.locator('html').getAttribute('lang');
	const locale = locales.find((candidate) => candidate === lang) ?? baseLocale;
	await gotoHydrated(page, localizeHref('/', { locale }));
	const input = landingPage.importInput;
	await expect(input).toHaveAccessibleName(m.importComic({}, { locale }));
	await tabTo(page, input);
	const file = ctx.importFile ?? jsonFile(exportedFile(ctx).json);
	await input.setInputFiles(file);
}

/** The OPFS file names the comic's images need (bundled examples use `/…` paths). */
function storedNames(sources: string[]) {
	return sources.filter((src) => !src.startsWith('/')).sort((a, b) => a.localeCompare(b));
}

Given(
	'I made a comic from the article {string} and exported its data',
	async ({ page, ctx, $testInfo }, url: string) => {
		// Panel images too, so the file holds the cover and every panel's images. Making them
		// through the UI, then importing, passes the 10 s default only when the machine is idle;
		// set on the test as steps/language.ts does (test.slow() in a step doesn't extend it).
		$testInfo.setTimeout(60_000);
		ctx.comic = await createCompleteComic(page, { url });
		ctx.exported = await exportComicData(page);
	},
);

Given('I open my library in another browser', async ({ browser, baseURL, ctx }) => {
	const context = await browser.newContext({ baseURL });
	ctx.another = await context.newPage();
	await gotoHydrated(ctx.another, '/');
});

Given(
	'I have a Tusch comic file whose comic data is damaged',
	async ({ browser, baseURL, ctx }) => {
		const envelope = await exportInFreshBrowser(browser, baseURL);
		ctx.importFile = jsonFile({ ...envelope, comic: { ...envelope.comic, panels: 'not panels' } });
	},
);

Given(
	'I have a Tusch comic file from a newer version of Tusch',
	async ({ browser, baseURL, ctx }) => {
		const envelope = await exportInFreshBrowser(browser, baseURL);
		ctx.importFile = jsonFile({ ...envelope, version: envelope.version + 1 });
	},
);

Given('this browser has no storage space left', async ({ page }) => {
	// A full disk: every OPFS write fails the way the browser reports it.
	await page.addInitScript(() => {
		FileSystemFileHandle.prototype.createWritable = () =>
			Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
	});
});

When('I import that file from my library', async ({ page, ctx }) => {
	await importFile(activePage(page, ctx), ctx);
});

When('I go back to my library', async ({ page, ctx }) => {
	const target = activePage(page, ctx);
	// Leaving before the comic page opens would cancel the import still writing its images.
	await expect(target).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	await new LandingPage(target).goto();
});

When("I import a file that isn't a Tusch comic file from my library", async ({ page, ctx }) => {
	ctx.importFile = {
		name: 'notes.json',
		mimeType: 'text/plain',
		buffer: Buffer.from('Remember to buy milk.'),
	};
	await importFile(activePage(page, ctx), ctx);
});

Then(
	'its comic page opens with the same title, cover, panels and characters, images included',
	async ({ ctx, page }) => {
		const target = activePage(page, ctx);
		const original = ComicSchema.parse((exportedFile(ctx).json as Envelope).comic);
		await expect(target).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
		const id = target.url().split('/').at(-1) ?? '';
		expect(id).not.toBe(original.id);

		const imported = await storedComic(target, id);
		expect(imported.title).toBe(original.title);
		await expect(target.getByRole('heading', { name: original.title, level: 1 })).toBeVisible();
		expect(imported.cover).toBeDefined();
		expect(imported.panels.map((panel) => panel.id)).not.toEqual(
			original.panels.map((panel) => panel.id),
		);
		expect(imported.panels.map(({ captions, dialogue }) => ({ captions, dialogue }))).toEqual(
			original.panels.map(({ captions, dialogue }) => ({ captions, dialogue })),
		);
		expect(imported.characters.map((character) => character.name)).toEqual(
			original.characters.map((character) => character.name),
		);

		// Every image is its own stored file with the exported bytes, not a `data:` URL.
		const from = imageSources(original);
		const to = imageSources(imported);
		expect(to).toHaveLength(from.length);
		expect(from.length).toBeGreaterThanOrEqual(3);
		expect(await storedFiles(target)).toEqual(expect.arrayContaining(to));
		for (const [index, src] of to.entries()) {
			expect(await storedFileBase64(target, src)).toBe(from[index]?.split(',')[1]);
		}
	},
);

Then('my library lists it, also after I reload', async ({ ctx, page }) => {
	const target = activePage(page, ctx);
	const { title } = comicFrom(ctx);
	const landingPage = await new LandingPage(target).goto();
	await expect(landingPage.readLink(title)).toBeVisible();
	await target.reload();
	await expect(landingPage.readLink(title)).toBeVisible();
});

When('I delete the copy from my library', async ({ page, ctx }) => {
	const original = comicFrom(ctx);
	const landingPage = await new LandingPage(page).goto();
	await expect.poll(async () => (await storedComics(page)).length).toBe(2);
	const copy = (await storedComics(page)).find((comic) => comic.id !== original.id);
	const card = landingPage.cards.filter({ has: page.locator(`a[href="/comic/${copy?.id}/view"]`) });
	await activate(
		page,
		card.getByRole('button', { name: m.deleteComic({ title: original.title }) }),
	);
	await confirmDeletion(page);
	await expect(landingPage.readLink(original.title)).toHaveCount(1);
});

Then('the original still opens with its cover and panel images', async ({ page, ctx }) => {
	const original = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${original.id}`);
	expect(await storedFiles(page)).toEqual(
		expect.arrayContaining(storedNames(imageSources(await storedComic(page, original.id)))),
	);
	const images = page.getByRole('main').locator('img');
	await expect(images.first()).toBeVisible();
	await expect
		.poll(() =>
			images.evaluateAll((elements) =>
				elements.every((element) => (element as HTMLImageElement).naturalWidth > 0),
			),
		)
		.toBe(true);
});

Then('I see the error {string}', async ({ page, ctx }, message: string) => {
	const target = activePage(page, ctx);
	await expect(errorRegion(target)).toContainText(message);
	// The copy is the translated message, not text written into the test.
	expect([
		m.importNotComicFile(),
		m.importDamagedFile(),
		m.importNewerVersion(),
		m.importNoStorage(),
	]).toContain(message);
});

async function expectLibraryCount(page: Page, heading: string, count: number) {
	await expect(page.getByRole('heading', { name: heading })).toBeVisible();
	const landingPage = new LandingPage(page);
	await expect(
		landingPage.comicsHeading.locator('xpath=..').getByText(String(count), { exact: true }),
	).toBeVisible();
}

Then(
	'my library still shows {string} with {int} next to it',
	async ({ page }, heading: string, count: number) => {
		await expectLibraryCount(page, heading, count);
	},
);

Then(
	'my library still shows {string} with {int} next to it, and no image of the file is saved',
	async ({ page, ctx }, heading: string, count: number) => {
		await expectLibraryCount(page, heading, count);
		// Only the original's own files remain; the import rolled back what it staged.
		const original = ComicSchema.parse((exportedFile(ctx).json as Envelope).comic);
		expect(await storedFiles(page)).toHaveLength(imageSources(original).length);
	},
);
