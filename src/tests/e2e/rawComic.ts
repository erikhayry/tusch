import { m } from '#lib/paraglide/messages.js';
import type { Page } from '@playwright/test';

/** The raw view's JSON, parsed (REQ-027). */
export async function rawComic(page: Page) {
	const code = page.getByRole('region', { name: m.rawComicJson() }).locator('code');
	return JSON.parse((await code.textContent()) ?? '');
}
