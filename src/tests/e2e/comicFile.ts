import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { m } from '#lib/paraglide/messages.js';
import type { ComicFile, Ctx } from './bdd';
import { activate } from './keyboard';
import { WorkspacePage } from './workspace/pages/workspacePage';
import { LibraryPage } from './library/pages/libraryPage';
import { gotoHydrated } from './gotoHydrated';

/** A comic file as v1 exported it (src/tests/fixtures/README.md). */
export const v1ComicFile = (): ComicFile['json'] =>
	JSON.parse(
		readFileSync(path.resolve(import.meta.dirname, '../fixtures/comic-file-v1.json'), 'utf8'),
	);

/** `json` as the file a user would choose. */
export const jsonFile = (json: unknown, name = 'comic.json') => ({
	name,
	mimeType: 'application/json',
	buffer: Buffer.from(JSON.stringify(json)),
});

/**
 * Picks "Back up or move to another browser" in the comic's Share and export menu by keyboard:
 * Enter opens it, the arrows move, Enter picks (REQ-90-1). Returns the saved file.
 */
export async function exportComicData(page: Page, comicUrl: string): Promise<ComicFile> {
	const workspace = new WorkspacePage(page);
	if (new URL(page.url()).pathname !== new URL(comicUrl, page.url()).pathname) {
		await gotoHydrated(page, comicUrl);
	}
	await expect(workspace.title).toBeVisible();
	await activate(page, page.getByRole('button', { name: m.shareAndExport(), exact: true }));
	const item = page.getByRole('menuitem', { name: m.backUpComic() });
	await expect(item).toBeVisible();
	for (let step = 0; step < 3 && (await item.getAttribute('data-highlighted')) === null; step++) {
		await page.keyboard.press('ArrowDown');
	}
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.keyboard.press('Enter'),
	]);
	const chunks: Buffer[] = [];
	for await (const chunk of await download.createReadStream()) {
		chunks.push(Buffer.from(chunk));
	}
	return { name: download.suggestedFilename(), json: JSON.parse(Buffer.concat(chunks).toString()) };
}

/** The page a scenario acts in: "another browser" once it opened one. */
export const activePage = (page: Page, ctx: Ctx) => ctx.another ?? page;

/**
 * Picks `item` from the Library's New menu by keyboard (#726): Enter on its button opens it,
 * the arrows move to the item, Enter picks it.
 */
export async function pickFromNewMenu(page: Page, item: string, locale: 'en' | 'sv-se' = 'en') {
	await activate(
		page,
		page
			.getByRole('main')
			.getByRole('button', { name: m.moreWaysToStart({}, { locale }), exact: true }),
	);
	const target = page.getByRole('menuitem', { name: item, exact: true });
	await expect(target).toBeVisible();
	for (let step = 0; step < 5 && (await target.getAttribute('data-highlighted')) === null; step++) {
		await page.keyboard.press('ArrowDown');
	}
	await page.keyboard.press('Enter');
}

/** Chooses the scenario's file with the New menu's Import, reached by keyboard. */
export async function importFile(page: Page, ctx: Ctx) {
	const library = new LibraryPage(page);
	if (new URL(page.url()).pathname !== '/') {
		await library.goto();
	}
	const file = ctx.importFile ?? (ctx.exported && jsonFile(ctx.exported.json, ctx.exported.name));
	if (!file) {
		throw new Error('No file to import: export one or make one first');
	}
	// In the language the scenario chose (REQ-495-3).
	const locale = ctx.locale ?? 'en';
	const chooser = page.waitForEvent('filechooser');
	await pickFromNewMenu(page, m.importComic({}, { locale }), locale);
	await (await chooser).setFiles(file);
}
