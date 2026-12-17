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
export async function storeComics(page: Page, comics: ReadonlyArray<unknown>) {
	const snapshot = JSON.stringify({ version: 2, comics });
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
