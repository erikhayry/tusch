import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { activate } from './keyboard';

/**
 * Confirm a deletion in the alert dialog its button opened (shadcn-svelte `Alert Dialog`,
 * #454): every Delete and Remove button asks first, then its form posts.
 */
export async function confirmDeletion(page: Page) {
	const dialog = await focusedAlertDialog(page);
	await activate(page, dialog.getByRole('button', { name: m.confirmDeletion() }));
	await expect(dialog).toBeHidden();
}

/**
 * The open alert dialog, once it has taken focus: it moves focus into itself just after it
 * opens, and a Tab before that leaves the dialog and moves where focus returns on close.
 */
export async function focusedAlertDialog(page: Page) {
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toBeVisible();
	await expect
		.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="alertdialog"]')))
		.toBe(true);
	return dialog;
}
