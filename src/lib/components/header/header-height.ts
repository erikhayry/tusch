import { Effect } from 'effect';
import { Mount } from 'effect/ui';

/**
 * Keeps `--header-height` on the page at the sticky header's height, so what sticks below it
 * (the workspace's tabs on a phone, REQ-539-3) sits just under it. The header wraps to two
 * rows at 320 px, so no fixed value fits.
 */
export const HeaderHeight = Mount.make('HeaderHeight', {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const root = node.ownerDocument.documentElement;
		const observer = new ResizeObserver(() => {
			root.style.setProperty('--header-height', `${node.getBoundingClientRect().height}px`);
		});
		observer.observe(node);
		return Effect.sync(() => {
			observer.disconnect();
			root.style.removeProperty('--header-height');
		});
	}),
);
