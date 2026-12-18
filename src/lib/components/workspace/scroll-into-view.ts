import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';

/**
 * Scrolls the storyboard's own box so the current panel's page shows at its top as it opens
 * (REQ-238-2). It sets the box's scroll offset and leaves the page alone: `scrollIntoView`
 * would also move where the browser starts Tab from, so the first Tab would skip the header.
 */
/** The nearest box around `node` that scrolls: the pages list, past each page's own grid. */
const scrollBoxOf = (node: HTMLElement) => {
	for (let box = node.parentElement; box !== null; box = box.parentElement) {
		if (box.scrollHeight > box.clientHeight && getComputedStyle(box).overflowY === 'auto') {
			return box;
		}
	}
	return null;
};

export const ScrollIntoView = Mount.make('ScrollIntoView', {}, (node: HTMLElement) =>
	// After the next frame, once the list is in the page and laid out.
	Effect.callback<void>((resume) => {
		const frame = requestAnimationFrame(() => resume(Effect.void));
		return Effect.sync(() => cancelAnimationFrame(frame));
	}).pipe(
		Effect.map(() => {
			const box = scrollBoxOf(node);
			if (box) {
				// The panel's page, so its heading shows above it.
				const anchor = node.closest('[data-page]') ?? node;
				box.scrollTop += anchor.getBoundingClientRect().top - box.getBoundingClientRect().top;
			}
			return Component.noop;
		}),
	),
);
