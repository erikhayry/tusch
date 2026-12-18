// Each page layout's name, as the storyboard shows it (docs/v2/ux-proposal.md, "Storyboard").
import { m } from '#lib/paraglide/messages.js';
import type { ComicPage } from '#lib/types/comic.ts';

export const LAYOUT_NAMES: Record<ComicPage['layout'], () => string> = {
	one: () => m.layoutOne(),
	'two-stacked': () => m.layoutTwoStacked(),
	'two-side-by-side': () => m.layoutTwoSideBySide(),
	'big-and-two-small': () => m.layoutBigAndTwoSmall(),
	'four-grid': () => m.layoutFourGrid(),
};
