import { tick } from 'svelte';

/**
 * Restore and remove swap out the control that had focus, which drops focus to <body>.
 * Wait for the DOM to update, then focus the control that replaces it.
 */
export async function focusAfterUpdate(button: () => HTMLButtonElement | undefined) {
	await tick();
	button()?.focus();
}
