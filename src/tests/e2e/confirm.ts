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
export function focusedAlertDialog(page: Page) {
	return focusedDialog(page, ['alertdialog']);
}

/**
 * The dialog that holds focus, of any kind. A progress dialog opens over the dialog it was
 * started from (a crop fix's, or the add-panel popup), so two can be open; focus says which.
 * `:focus-within` includes a dialog that is itself focused.
 */
export async function focusedOpenDialog(page: Page) {
	const focused = page.locator('[role="alertdialog"]:focus-within, [role="dialog"]:focus-within');
	await expect(focused).toHaveCount(1);
	return focused;
}

/**
 * The open dialog of either kind (a removal's alert dialog or the progress dialog), once it
 * has taken focus; see `focusedAlertDialog`.
 */
export async function focusedDialog(
	page: Page,
	roles: ('alertdialog' | 'dialog')[] = ['alertdialog', 'dialog'],
) {
	const [first, ...rest] = roles.map((role) => page.getByRole(role));
	const dialog = rest.reduce((either, next) => either.or(next), first);
	await expect(dialog).toBeVisible();
	const selector = roles.map((role) => `[role="${role}"]`).join(',');
	await expect
		.poll(() => page.evaluate((s) => !!document.activeElement?.closest(s), selector))
		.toBe(true);
	return dialog;
}
