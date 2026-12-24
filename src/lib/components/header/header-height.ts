import { Effect } from 'effect';
import { Mount } from 'effect/ui';

/** How much of the window a bar covers now; 0 when it scrolls with the page or stands beside it. */
type Covered = (bar: HTMLElement, root: HTMLElement) => number;

const bars = new Map<Element, { readonly property: string; readonly covered: Covered }>();

/**
 * One observer for every bar: the heights are all read before any is written. A write on the
 * root restyles the whole page, so reading after one would do that work twice, which is slow
 * when a long comic opens (#1035). A bar that covers nothing leaves its property unset.
 */
const observer =
	typeof ResizeObserver === 'undefined'
		? null
		: new ResizeObserver((entries) => {
				const heights = entries.flatMap(({ target }) => {
					const bar = bars.get(target);
					const root = target.ownerDocument.documentElement;
					return bar && target instanceof HTMLElement
						? [{ root, property: bar.property, height: bar.covered(target, root) }]
						: [];
				});
				for (const { root, property, height } of heights) {
					if (height > 0) {
						root.style.setProperty(property, `${height}px`);
					} else {
						root.style.removeProperty(property);
					}
				}
			});

const keepHeight = (property: string, covered: Covered) => (node: HTMLElement) =>
	Effect.callback<never>(() => {
		bars.set(node, { property, covered });
		observer?.observe(node);
		return Effect.sync(() => {
			observer?.unobserve(node);
			bars.delete(node);
			node.ownerDocument.documentElement.style.removeProperty(property);
		});
	});

/**
 * Keeps `--header-height` on the page at the sticky header's height, so what sticks below it
 * (the workspace's tabs on a phone, REQ-539-3) sits just under it. The header wraps to two
 * rows at 320 px, so no fixed value fits. The Library's side panel uses it too, as its bar.
 */
export const HeaderHeight = Mount.make(
	'HeaderHeight',
	{},
	keepHeight('--header-height', (bar, root) => {
		// Only a bar pinned across the page's top, such as the editor's on a phone inside the
		// page's margins (#810): the Library's side panel is a column from 48em, and nothing
		// scrolls under it (#787).
		const { width, height } = bar.getBoundingClientRect();
		const pinned = ['sticky', 'fixed'].includes(getComputedStyle(bar).position);
		return pinned && width >= root.clientWidth / 2 ? height : 0;
	}),
);

/**
 * Keeps `--footer-height` on the page at a bar fixed to the screen's foot, such as the editor's
 * bottom bar on a phone (#810), so focus never lands under it and the status bar sits above it.
 * A bar in the flow, as from 48em, sets none.
 */
export const FooterHeight = Mount.make(
	'FooterHeight',
	{},
	keepHeight('--footer-height', (bar) =>
		getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().height : 0,
	),
);
