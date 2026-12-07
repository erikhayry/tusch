import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { activate } from './keyboard';

/**
 * Confirm a deletion in the alert dialog its button opened (shadcn-svelte `Alert Dialog`,
 * #454): every Delete and Remove button asks first, then its form posts.
 */
export async function confirmDeletion(page: Page) {
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toBeVisible();
	// The dialog moves focus into itself just after it opens; a Tab before that leaves it.
	await expect
		.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="alertdialog"]')))
		.toBe(true);
	await activate(page, dialog.getByRole('button', { name: m.confirmDeletion() }));
	await expect(dialog).toBeHidden();
}
