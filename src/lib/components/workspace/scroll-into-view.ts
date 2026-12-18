import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';

/**
 * Scrolls the storyboard's own box so the current panel shows at its top as the page opens
 * (REQ-238-2). It sets the box's scroll offset and leaves the page alone: `scrollIntoView`
 * would also move where the browser starts Tab from, so the first Tab would skip the header.
 */
export const ScrollIntoView = Mount.make('ScrollIntoView', {}, (node: HTMLElement) =>
	// After the next frame, once the list is in the page and laid out.
	Effect.callback<void>((resume) => {
		const frame = requestAnimationFrame(() => resume(Effect.void));
		return Effect.sync(() => cancelAnimationFrame(frame));
	}).pipe(
		Effect.map(() => {
			const box = node.closest('ol');
			if (box && box.scrollHeight > box.clientHeight) {
				box.scrollTop += node.getBoundingClientRect().top - box.getBoundingClientRect().top;
			}
			return Component.noop;
		}),
	),
);
