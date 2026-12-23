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
			readonly imageId: string;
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
 * A character's crop from each panel, in panel order. A panel's crops are those of its
 * current image (`imageCropIds`), so a replaced image's don't count; a panel saved before
 * crops were listed matches them by panel.
 */
export const currentCrops = (comic: Comic, character: Character) =>
	comic.panels.flatMap((panel, index) => {
		const listed = panel.imageCropIds;
		const image = character.images.find((crop) =>
			listed ? listed.includes(crop.id) : crop.panelId === panel.id,
		);
		return image ? [{ number: index + 1, panelId: panel.id, image }] : [];
	});

/**
 * A character's tiles, one per panel and in panel order (REQ-472-1): its stored crop, or a
 * preview when the panel image places the character with no crop stored (REQ-472-3). The
 * appearance count is the number of tiles.
 */
export const castTiles = (comic: Comic, character: Character): ReadonlyArray<CastTile> => {
	const stored = currentCrops(comic, character);
	return comic.panels.flatMap((panel, index): ReadonlyArray<CastTile> => {
		const number = index + 1;
		const crop = stored.find(({ panelId }) => panelId === panel.id);
		if (crop) {
			return [
				{
					_tag: 'Stored',
					number,
					panelId: panel.id,
					imageId: crop.image.id,
					head: crop.image.head,
				},
			];
		}
		const shown = shownVariant(panel.image);
		const placed = shown?.characters?.find(({ id }) => id === character.id);
		return shown && placed
			? [{ _tag: 'Preview', number, panelId: panel.id, src: shown.src, box: placed.head }]
			: [];
	});
};

/**
 * One of a character's own lines, for its speech bubble over the right panel (#831): the first
 * it says, in panel order. Undefined when it never speaks.
 */
export const lineOf = (comic: Comic, characterId: string) =>
	comic.panels
		.flatMap(({ dialogue }) => dialogue)
		.find((line) => line.characterId === characterId && line.text.trim() !== '')
		?.text.trim();

/**
 * The characters a panel's image can be given a reference for, in the comic's order
 * (REQ-439-3): those who speak in the panel, and those its image places though they are
 * silent (REQ-439-1), each with its crops from the other panels (REQ-100-1). A character with
 * none has no chip.
 */
export const referenceChoices = (comic: Comic, panelId: string) => {
	const panel = comic.panels.find(({ id }) => id === panelId);
	if (!panel) {
		return [];
	}
	const speakers = new Set(panel.dialogue.map(({ characterId }) => characterId));
	const placed = new Set(shownVariant(panel.image)?.characters?.map(({ id }) => id));
	return comic.characters.flatMap((character) => {
		if (!speakers.has(character.id) && !placed.has(character.id)) {
			return [];
		}
		const crops = currentCrops(comic, character).filter((crop) => crop.panelId !== panelId);
		return crops.length > 0 ? [{ characterId: character.id, name: character.name, crops }] : [];
	});
};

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
