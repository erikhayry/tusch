import type { Page } from '@playwright/test';
import type { Comic } from '#lib/types/comic.ts';

/** Where v1 kept its comics, and v2 keeps them too (docs/rules/architecture.md, "Storage"). */
const COMICS_KEY = 'comics_db';

/** The comics stored in this browser, as raw JSON objects. */
export function storedComics(page: Page): Promise<Record<string, unknown>[]> {
	return page.evaluate(
		(key) => JSON.parse(localStorage.getItem(key) ?? '{"comics":[]}').comics,
		COMICS_KEY,
	);
}

/** The stored comic at a comic address (`/comic/<id>…`), as v2 saved it. */
export async function storedComic(page: Page, address: string): Promise<Comic> {
	const id = new URL(address, 'http://tusch').pathname.split('/')[2];
	const comic = (await storedComics(page)).find((each) => each.id === id);
	if (!comic) {
		throw new Error(`No stored comic ${id}`);
	}
	return comic as unknown as Comic;
}

/**
 * Puts comics in this browser's storage, as an earlier visit left them. On the app's page it
 * writes at once; before the first page it writes as that page loads, once per tab, so a
 * reload keeps what the app has written since.
 */
export async function storeComics(page: Page, comics: ReadonlyArray<unknown>, version = 2) {
	const snapshot = JSON.stringify({ version, comics });
	if (page.url().startsWith('http')) {
		await page.evaluate(([key, value]) => localStorage.setItem(key, value), [COMICS_KEY, snapshot]);
		return;
	}
	await page.addInitScript(
		([key, value]) => {
			if (sessionStorage.getItem('tusch-seeded') === null) {
				sessionStorage.setItem('tusch-seeded', '1');
				localStorage.setItem(key, value);
			}
		},
		[COMICS_KEY, snapshot],
	);
}

/**
 * The names of the full image files kept in this browser's storage (OPFS), sorted. A small
 * copy (#902) goes with its image, so the checks of which images are kept leave it out:
 * `allStoredFiles` lists the copies too.
 */
export async function storedFiles(page: Page): Promise<string[]> {
	return (await allStoredFiles(page)).filter((name) => !isSmallCopy(name));
}

/** Every file kept in this browser's storage (OPFS), small copies included, sorted. */
export function allStoredFiles(page: Page): Promise<string[]> {
	return page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const names: string[] = [];
		for await (const name of (root as unknown as { keys(): AsyncIterable<string> }).keys()) {
			names.push(name);
		}
		return names.sort();
	});
}

/** A stored image file's bytes, as base64: what a data URL of it carries. */
export function storedFileBase64(page: Page, name: string): Promise<string> {
	return page.evaluate(async (file) => {
		const root = await navigator.storage.getDirectory();
		const blob = await (await root.getFileHandle(file)).getFile();
		const bytes = new Uint8Array(await blob.arrayBuffer());
		let binary = '';
		for (const byte of bytes) {
			binary += String.fromCharCode(byte);
		}
		return btoa(binary);
	}, name);
}

/** Deletes every image file, as a browser that cleared its storage would. */
export async function loseStoredFiles(page: Page) {
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		for await (const name of (root as unknown as { keys(): AsyncIterable<string> }).keys()) {
			await root.removeEntry(name, { recursive: true });
		}
	});
}

/** Deletes one image file, as a browser that lost it would. */
export async function loseStoredFile(page: Page, name: string) {
	await page.evaluate(async (file) => {
		const root = await navigator.storage.getDirectory();
		await root.removeEntry(file);
	}, name);
}

/** The small copy kept beside an image file: `<uuid>.webp` → `<uuid>.small.webp` (#902). */
export const smallCopyOf = (name: string) => name.replace(/\.webp$/, '.small.webp');

/** Whether a stored file is a small copy rather than a full image. */
export const isSmallCopy = (name: string) => name.endsWith('.small.webp');

/**
 * The image files in this browser's storage a comic names, once each: not the bundled images
 * (`/…`) or `data:` ones, which have no file and no small copy.
 */
export function ownImageFiles(comic: unknown): string[] {
	const names = (JSON.stringify(comic).match(/"src":"[^"]*"/g) ?? []).map((pair) =>
		pair.slice(7, -1),
	);
	return [...new Set(names.filter((src) => !src.startsWith('/') && !src.startsWith('data:')))];
}

/** Deletes only the small copies, as a browser that lost some of its files would. */
export async function loseSmallCopies(page: Page) {
	for (const name of (await allStoredFiles(page)).filter(isSmallCopy)) {
		await loseStoredFile(page, name);
	}
}
