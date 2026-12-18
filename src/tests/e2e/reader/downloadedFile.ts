import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activate } from '../keyboard';
import { ReaderPage } from './pages/readerPage';

/** An A4 page at 96 dpi (210 × 297 mm), the size printing is checked at (REQ-89-1). */
export const A4 = { width: 794, height: 1123 };
/** The same page on its side. */
export const A4_LANDSCAPE = { width: A4.height, height: A4.width };

export type DownloadPlace = 'bar' | 'end';

/** The saved file, as the browser handed it over. */
export type SavedFile = { readonly name: string; readonly html: string };

/**
 * Picks "Download to read anywhere" from a Download menu by keyboard: Enter opens it, the
 * arrows move, Enter picks (REQ-88-1). Returns the saved file's name and text.
 */
export async function downloadFile(reader: ReaderPage, place: DownloadPlace = 'bar') {
	const { page } = reader;
	const scope = place === 'bar' ? reader.bar : reader.endCard;
	await activate(page, scope.getByRole('button', { name: m.download(), exact: true }));
	const item = page.getByRole('menuitem', { name: m.downloadFile() });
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
	return { name: download.suggestedFilename(), html: Buffer.concat(chunks).toString() };
}

/**
 * Opens a saved file in this tab with no network, as someone who got the file would: a
 * fresh blank page, so nothing of the app runs, and offline, so a picture or font that isn't
 * in the file can't load.
 */
export async function openFile(
	page: Page,
	{ html }: SavedFile,
	viewport = { width: 1280, height: 720 },
) {
	await page.goto('about:blank');
	await page.context().setOffline(true);
	await page.setViewportSize(viewport);
	await page.setContent(html, { waitUntil: 'load' });
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Every image on the page has its file; returns how many there are. */
export async function loadedImages(page: Page) {
	const images = page.locator('img');
	await expect
		.poll(() =>
			images.evaluateAll((all) =>
				all.every((image) => (image as HTMLImageElement).naturalWidth > 0),
			),
		)
		.toBe(true);
	return images.count();
}
