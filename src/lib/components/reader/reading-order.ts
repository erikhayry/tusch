import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageFormat, Panel, ResponsivePanelImage } from '#lib/types/comic.ts';

/** A panel the Reader shows, with its number in the comic. */
export type ReadPanel = { readonly panel: Panel; readonly number: number };

/**
 * The panels a reader reads, in order. Once the user has set up pages, only the panels on a
 * page are read: those on a page's side are kept but left out (REQ-593). A panel keeps its
 * number in the comic, which follows its page.
 */
export const readPanels = (comic: Comic): ReadonlyArray<ReadPanel> => {
	const placed =
		comic.pages === undefined
			? null
			: new Set(comic.pages.flatMap(({ slots }) => slots.filter((id) => id !== null)));
	return comic.panels.flatMap((panel, index) =>
		placed === null || placed.has(panel.id) ? [{ panel, number: index + 1 }] : [],
	);
};

/** A comic without a saved format means both (REQ-103-1). */
export const imageFormatOf = (comic: Pick<Comic, 'imageFormat'>): ImageFormat =>
	comic.imageFormat ?? 'both';

/**
 * Whether a picture is shown phone-shaped on a landscape screen (REQ-417, REQ-459): an image
 * with no landscape variant, or an empty frame in a portrait-only comic.
 */
export const isPhoneShaped = (image: ResponsivePanelImage | undefined, format: ImageFormat) =>
	image === undefined ? format === 'portrait' : image.landscape === undefined;

/**
 * "1 panel" or "n panels": the end card's count of the panels read (REQ-299-2), so a panel
 * kept off the pages isn't counted (REQ-593-12).
 */
export const panelCount = (comic: Comic) => {
	const count = readPanels(comic).length;
	return count === 1 ? m.panelCountOne() : m.panelCountMany({ count });
};
