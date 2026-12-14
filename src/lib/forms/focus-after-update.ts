import { tick } from 'svelte';

/**
 * Restore and remove swap out the control that had focus, which drops focus to <body>.
 * Wait for the DOM to update, then focus the control that replaces it.
 */
export async function focusAfterUpdate(button: () => HTMLButtonElement | undefined) {
	await tick();
	button()?.focus();
}

/** The removal buttons of one list (`DeleteItemForm`'s `listId`), in document order. */
export function removalButtons(listId: string): HTMLElement[] {
	return [...document.querySelectorAll<HTMLElement>(`[data-removal-list="${CSS.escape(listId)}"]`)];
}

/**
 * Removing an item takes its own button away. Focus the same button on the item that took its
 * place, else on the one before it, else the list's heading (WCAG 2.4.3, #225).
 */
export async function focusAfterRemoval(listId: string, removedIndex: number) {
	await tick();
	const buttons = removalButtons(listId);
	(buttons[removedIndex] ?? buttons[removedIndex - 1] ?? document.getElementById(listId))?.focus();
}
