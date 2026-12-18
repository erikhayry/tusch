// Each page layout's name, and whether it fits the comic's images, as the storyboard and page
// mode show them (docs/v2/ux-proposal.md, "Storyboard" and "Page edit mode").
import type { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import {
	type Comic,
	type ImageFormat,
	LAYOUTS_PER_FORMAT,
	type PageLayout,
} from '#lib/types/comic.ts';

export const LAYOUT_NAMES: Record<PageLayout, () => string> = {
	one: () => m.layoutOne(),
	'two-stacked': () => m.layoutTwoStacked(),
	'two-side-by-side': () => m.layoutTwoSideBySide(),
	'big-and-two-small': () => m.layoutBigAndTwoSmall(),
	'four-grid': () => m.layoutFourGrid(),
};

/** The layouts the comic's images fit, in the picker's order (REQ-595-1). */
export const layoutsFor = (comic: Pick<Comic, 'imageFormat'>) =>
	LAYOUTS_PER_FORMAT[comic.imageFormat ?? 'both'];

/** Why a layout doesn't fit; a comic of both formats fits every layout. */
const MISFITS: Record<Exclude<ImageFormat, 'both'>, () => string> = {
	portrait: () => m.layoutMisfitPortrait(),
	landscape: () => m.layoutMisfitLandscape(),
};

/**
 * A page kept in a layout its images no longer fit, after the image format changed: a warning
 * icon and a note, so colour isn't the only signal (REQ-595-2). Nothing when it fits.
 */
export const misfitNote = <M>(
	h: Html.H<M>,
	comic: Pick<Comic, 'imageFormat'>,
	layout: PageLayout,
	className: string,
) => {
	const format = comic.imageFormat ?? 'both';
	return format === 'both' || layoutsFor(comic).includes(layout)
		? null
		: h.p
				.class(className)
				.children(h.span.attr('aria-hidden', 'true').children('⚠'), ' ', MISFITS[format]());
};
