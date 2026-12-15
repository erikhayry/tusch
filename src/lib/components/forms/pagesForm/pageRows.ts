import type { PlacedPage } from '#lib/types/comic-pages.ts';

/**
 * A page's rows, one per panel: the panels in its slots in slot order, then the panels on its
 * side (REQ-594-4). The side's panels are marked, so their row says they are not on a page.
 */
export function pageRows(page: PlacedPage) {
	const slotted = page.slots.flatMap((placed) => (placed ? [{ placed, onSide: false }] : []));
	return [...slotted, ...page.side.map((placed) => ({ placed, onSide: true }))];
}
