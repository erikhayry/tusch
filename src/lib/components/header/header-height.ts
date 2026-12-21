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
			// Only a bar pinned across the page's top, such as the editor's on a phone inside the
			// page's margins (#810): the Library's side panel is a column from 48em, and nothing
			// scrolls under it (#787).
			const box = node.getBoundingClientRect();
			const pinned = ['sticky', 'fixed'].includes(getComputedStyle(node).position);
			const across = pinned && box.width >= root.clientWidth / 2;
			root.style.setProperty('--header-height', `${across ? box.height : 0}px`);
		});
		observer.observe(node);
		return Effect.sync(() => {
			observer.disconnect();
			root.style.removeProperty('--header-height');
		});
	}),
);

/**
 * Keeps `--footer-height` on the page at a bar fixed to the screen's foot, such as the editor's
 * bottom bar on a phone (#810), so focus never lands under it and the status bar sits above it.
 * A bar in the flow, as from 48em, sets none.
 */
export const FooterHeight = Mount.make('FooterHeight', {}, (node: HTMLElement) =>
	Effect.callback<never>(() => {
		const root = node.ownerDocument.documentElement;
		const observer = new ResizeObserver(() => {
			const fixed = getComputedStyle(node).position === 'fixed';
			root.style.setProperty(
				'--footer-height',
				`${fixed ? node.getBoundingClientRect().height : 0}px`,
			);
		});
		observer.observe(node);
		return Effect.sync(() => {
			observer.disconnect();
			root.style.removeProperty('--footer-height');
		});
	}),
);
