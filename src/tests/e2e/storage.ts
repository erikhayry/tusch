import type { Page } from '@playwright/test';

/** Where v1 kept its comics, and v2 keeps them too (docs/rules/architecture.md, "Storage"). */
const COMICS_KEY = 'comics_db';

/** The comics stored in this browser, as raw JSON objects. */
export function storedComics(page: Page): Promise<Record<string, unknown>[]> {
	return page.evaluate(
		(key) => JSON.parse(localStorage.getItem(key) ?? '{"comics":[]}').comics,
		COMICS_KEY,
	);
}
