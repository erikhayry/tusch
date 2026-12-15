import { m } from '#lib/paraglide/messages.js';
import type { PageLayout } from '#lib/types/index.ts';

/** The copy for each page layout choice (REQ-496-1). */
export const PAGE_LAYOUT_LABELS: Record<PageLayout, () => string> = {
	one: () => m.layoutOne(),
	'two-stacked': () => m.layoutTwoStacked(),
	'two-side-by-side': () => m.layoutTwoSideBySide(),
	'big-and-two-small': () => m.layoutBigAndTwoSmall(),
	'four-grid': () => m.layoutFourGrid(),
};
