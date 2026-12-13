import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { PageLayout } from '#lib/types/index.ts';

/** The copy for each page layout choice (REQ-496-1). */
export const PAGE_LAYOUT_LABELS: Record<PageLayout, () => string> = {
	one: () => m.layoutOne(),
	'two-stacked': () => m.layoutTwoStacked(),
	'two-side-by-side': () => m.layoutTwoSideBySide(),
	'big-and-two-small': () => m.layoutBigAndTwoSmall(),
	'four-grid': () => m.layoutFourGrid(),
};

/** "Holds panel 1" or "Holds panels 1, 2 and 3", the list in the locale's words. */
export function pageHoldsText(panelNumbers: readonly number[]): string {
	const [only] = panelNumbers;
	if (panelNumbers.length === 1 && only !== undefined) {
		return m.pageHoldsOne({ panel: only });
	}

	const list = new Intl.ListFormat(getLocale(), { style: 'long', type: 'conjunction' });
	return m.pageHoldsMany({ panels: list.format(panelNumbers.map(String)) });
}
