import { m } from '#lib/paraglide/messages.js';
import { type Page } from '@playwright/test';
import { activate } from './keyboard';
import { confirmDeletion } from './confirm';

/**
 * Removes the whole cover of a created comic. With two variants (REQ-280-1) the page offers
 * "Remove … cover" per variant and no "Delete Cover", so the landscape variant goes first
 * and the remaining cover is deleted; a "Portrait only" comic has just the one.
 */
export async function deleteCover(page: Page) {
	const landscape = page.getByRole('button', { name: m.removeLandscapeCover(), exact: true });
	if (await landscape.isVisible()) {
		await activate(page, landscape);
		await confirmDeletion(page);
	}
	await activate(page, page.getByRole('button', { name: m.deleteCover(), exact: true }));
	await confirmDeletion(page);
}
