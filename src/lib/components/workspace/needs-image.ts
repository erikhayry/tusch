import { isPanelsComic, landscapeOutOfDate, type Comic, type Panel } from '#lib/types/comic.ts';

/**
 * A quick strip's panels whose image couldn't be made, with their numbers in the comic
 * (REQ-583-4). A strip is drawn as it is made, so a panel without an image there needs one;
 * any other comic's panels are drawn one by one, and none is marked.
 */
export const panelsNeedingImage = (
	comic: Comic,
): ReadonlyArray<{ readonly panel: Panel; readonly number: number }> =>
	comic.layout === 'strip'
		? comic.panels.flatMap((panel, index) =>
				panel.image === undefined ? [{ panel, number: index + 1 }] : [],
			)
		: [];

/**
 * The panels of a Pages comic that have a portrait but no landscape image yet (#898): a Panels
 * comic drew only portraits, and switching to Pages never draws by itself, since each landscape
 * costs a drawing. Until one is drawn the Reader shows the portrait.
 */
export const panelsNeedingLandscape = (comic: Comic): ReadonlyArray<Panel> =>
	isPanelsComic(comic) || comic.kids
		? []
		: comic.panels.filter(
				({ image }) => image?.portrait !== undefined && image.landscape === undefined,
			);

/**
 * Whether a Pages comic's panel has a landscape made before its portrait was redrawn (#883).
 * It is never redrawn by itself, since that costs a drawing; the Reader shows it until it is.
 */
export const hasOutOfDateLandscape = (comic: Comic, panel: Panel | undefined): boolean =>
	!isPanelsComic(comic) && !comic.kids && landscapeOutOfDate(panel?.image);
