import type { Comic, Panel } from '#lib/types/comic.ts';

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
