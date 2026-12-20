import { Effect } from 'effect';
import { Mount } from 'effect/ui';

/**
 * Keeps `--header-height` on the page at the sticky header's height, so what sticks below it
 * (the workspace's tabs on a phone, REQ-539-3) sits just under it. The header wraps to two
 * rows at 320 px, so no fixed value fits. The Library's side panel uses it too, as its bar.
 */
export const HeaderHeight = Mount.make('HeaderHeight', {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const root = node.ownerDocument.documentElement;
		const observer = new ResizeObserver(() => {
			// Only a bar across the page's top: the Library's side panel is a column from 48em,
			// and nothing scrolls under it (#787).
			const box = node.getBoundingClientRect();
			const across = box.width >= root.clientWidth - 1;
			root.style.setProperty('--header-height', `${across ? box.height : 0}px`);
		});
		observer.observe(node);
		return Effect.sync(() => {
			observer.disconnect();
			root.style.removeProperty('--header-height');
		});
	}),
);
