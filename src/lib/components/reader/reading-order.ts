import { storyWords } from '#lib/features/comics/story-words.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	isPanelsComic,
	type Comic,
	type ImageFormat,
	type PageLayout,
	type Panel,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';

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

/** A panel in its page's slot, which gives it its cell's shape. */
type ReadCell = ReadPanel & { readonly slot: number };

/** A page as read: its layout, and the panels in its slots (empty slots left out). */
export type ReadPage = { readonly layout: PageLayout; readonly cells: ReadonlyArray<ReadCell> };

/**
 * The pages a reader reads, in order (REQ-496-5, REQ-496-7): each with the panels in its slots,
 * and none that holds no panel. Before the user set up pages, every panel is a page of its own,
 * and so is every panel of a Panels comic, whose pages give only which panels it reads and their
 * order (#897).
 */
export const readPages = (comic: Comic): ReadonlyArray<ReadPage> => {
	const pages = pagesInLayout(comic);
	return isPanelsComic(comic)
		? pages.flatMap(({ cells }) =>
				cells.map((cell) => ({ layout: 'one' as const, cells: [{ ...cell, slot: 0 }] })),
			)
		: pages;
};

/** The pages as stored, each with the panels in its slots, and none that holds no panel. */
const pagesInLayout = (comic: Comic): ReadonlyArray<ReadPage> => {
	const numbered = new Map(
		comic.panels.map((panel, index) => [panel.id, { panel, number: index + 1 }]),
	);
	const pages =
		comic.pages ?? comic.panels.map(({ id }) => ({ layout: 'one' as const, slots: [id] }));
	return pages.flatMap(({ layout, slots }) => {
		const cells = slots.flatMap((id, slot) => {
			const read = id === null ? undefined : numbered.get(id);
			return read === undefined ? [] : [{ ...read, slot }];
		});
		return cells.length === 0 ? [] : [{ layout, cells }];
	});
};

/**
 * Whether a page's cell is taller than wide on a landscape screen, so it shows a panel's
 * portrait image there, as on a phone.
 */
export const isTallCell = (layout: PageLayout, slot: number) =>
	layout === 'two-side-by-side' ||
	layout === 'four-grid' ||
	(layout === 'big-and-two-small' && slot > 0);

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
 * Whether a panel shows its portrait image on every screen, in a phone's shape on a landscape
 * one: always in a Panels comic, which reads one panel after another even on a wide screen and
 * keeps any landscape image it has for Pages (#897), else in a tall cell of its page.
 */
export const isPortraitPanel = (comic: Comic, layout: PageLayout, slot: number) =>
	isPanelsComic(comic) || isTallCell(layout, slot);

/**
 * "1 panel" or "n panels": the end card's count of the panels read (REQ-299-2), so a panel
 * kept off the pages isn't counted (REQ-593-12).
 */
const panelCount = (comic: Comic) => {
	const count = readPanels(comic).length;
	return count === 1 ? m.panelCountOne() : m.panelCountMany({ count });
};

/**
 * What the end card counts: a kids comic's words, as the panel screen counts them (#759), and
 * any other comic's panels.
 */
export const endCount = (comic: Comic) => {
	if (comic.kids) {
		const words = storyWords(comic);
		return words === 1 ? m.kidsWroteWordOne() : m.kidsWroteWordsMany({ count: words });
	}
	return panelCount(comic);
};
