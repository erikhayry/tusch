// What the Cast tab shows for each character (docs/v2/ux-proposal.md, "Cast"). Pure, so it is
// tested on its own.
import type { Comic } from '#lib/types/comic.ts';
import { shownVariant } from './selection';

type Character = Comic['characters'][number];
type Box = {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
};

/** One panel a character is in: its stored head crop, or a preview cut from the panel image. */
export type CastTile =
	| {
			readonly _tag: 'Stored';
			readonly number: number;
			readonly panelId: string;
			readonly head: Character['images'][number]['head'];
	  }
	| {
			readonly _tag: 'Preview';
			readonly number: number;
			readonly panelId: string;
			readonly src: string;
			readonly box: Box;
	  };

/**
 * A character's tiles, one per panel and in panel order (REQ-472-1). A panel's crops are those
 * of its current image (`imageCropIds`), so a replaced image's don't count; a panel saved
 * before crops were listed matches them by panel. A panel image that places the character with
 * no stored crop gives a preview (REQ-472-3). The appearance count is the number of tiles.
 */
export const castTiles = (comic: Comic, character: Character): ReadonlyArray<CastTile> =>
	comic.panels.flatMap((panel, index): ReadonlyArray<CastTile> => {
		const number = index + 1;
		const current = panel.imageCropIds;
		const stored = character.images.find((image) =>
			current ? current.includes(image.id) : image.panelId === panel.id,
		);
		if (stored) {
			return [{ _tag: 'Stored', number, panelId: panel.id, head: stored.head }];
		}
		const shown = shownVariant(panel.image);
		const placed = shown?.characters?.find(({ id }) => id === character.id);
		return shown && placed
			? [{ _tag: 'Preview', number, panelId: panel.id, src: shown.src, box: placed.head }]
			: [];
	});

/** An AI look as the few parts a reader checks: age, hair, eyes, build and outfit. */
export const lookParts = (character: Character) => {
	const look = character.description;
	if (!look) {
		return [];
	}
	const { top, bottom, footwear, accessories } = look.defaultOutfit;
	return [
		{ key: 'age', value: look.apparentAge },
		{ key: 'hair', value: look.facialFeatures.hairStyleAndColor },
		{ key: 'eyes', value: look.facialFeatures.eyeColorAndShape },
		{ key: 'build', value: look.bodyType },
		{ key: 'outfit', value: [top, bottom, footwear, ...accessories].filter(Boolean).join(', ') },
	] as const;
};
