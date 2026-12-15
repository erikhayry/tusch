import { m } from '#lib/paraglide/messages.js';
import {
	ImageAssetSchema,
	type Character,
	type CharacterImage,
	type Comic,
	type ComicStyle,
	type ImageAsset,
	type ImageFormat,
	type Panel,
} from '#lib/types/index.ts';
import { imageFormatOf, primaryVariant } from '#lib/types/image-variants.ts';
import type { LibraryGroup } from '#lib/types/routeData.ts';
import { z } from 'zod';

export const CharacterReferenceGroupSchema = z.object({
	characterId: z.string(),
	characterName: z.string(),
	options: z.array(
		z.object({
			/** Id of the stored `CharacterImage`; submitted as the radio value. */
			imageId: z.string(),
			/** 1-based position of the panel the crop was taken from. */
			panelNumber: z.number().int(),
			head: ImageAssetSchema,
			full: ImageAssetSchema,
		}),
	),
});
export type CharacterReferenceGroup = z.infer<typeof CharacterReferenceGroupSchema>;

/**
 * Characters that speak in the panel or appear in its current image, and have a
 * stored crop from a different panel, with those crops as options. A silent
 * character in the image is offered too: the user may need its look to stay
 * consistent. Crops of the panel itself are left out: they would be replaced by
 * the image being generated.
 */
export function getCharacterReferenceGroups(
	comics: readonly Comic[],
	comicId: string,
	panelId: string,
): CharacterReferenceGroup[] {
	const comic = getComic(comics, comicId);
	const panel = comic?.panels.find(({ id }) => id === panelId);
	if (!comic || !panel) {
		return [];
	}

	const speakerIds = new Set(panel.dialogue.map(({ characterId }) => characterId));
	const imageCharacterIds = new Set(
		primaryVariant(panel.image)?.asset.characters?.map(({ id }) => id),
	);
	return comic.characters
		.filter(({ id }) => speakerIds.has(id) || imageCharacterIds.has(id))
		.map((character) => ({
			characterId: character.id,
			characterName: character.name,
			options: character.images.flatMap((image) => {
				const index = comic.panels.findIndex(({ id }) => id === image.panelId);
				return image.panelId === panelId || index === -1
					? []
					: [
							{
								imageId: image.id,
								panelNumber: index + 1,
								head: image.head,
								full: image.full,
							},
						];
			}),
		}))
		.filter(({ options }) => options.length > 0)
		.map((group) => ({
			...group,
			options: group.options.toSorted((a, b) => a.panelNumber - b.panelNumber),
		}));
}

export function getComics(comics: readonly Comic[]): Comic[] {
	return [...comics];
}

/** The comic's group key: the first comic's id, or its own id when it started no group. */
const groupKeyOf = (comic: Comic) => comic.groupId ?? comic.id;

/**
 * The library's comics split into groups of comics made from each other (REQ-533) and the
 * single comics. A group needs two or more comics left, so a lone comic left behind by a
 * delete is a single. Both keep the order the comics were made in.
 */
export function getLibraryEntries(comics: readonly Comic[]): {
	groups: LibraryGroup[];
	singles: Comic[];
} {
	const membersByKey = new Map<string, Comic[]>();
	for (const comic of comics) {
		const key = groupKeyOf(comic);
		membersByKey.set(key, [...(membersByKey.get(key) ?? []), comic]);
	}

	return {
		groups: [...membersByKey.values()]
			.filter((members) => members.length > 1)
			.map((members) => ({ comics: members })),
		singles: comics.filter((comic) => membersByKey.get(groupKeyOf(comic))?.length === 1),
	};
}

/** The comic made from `source` joins the source's group, or starts one with it (REQ-533-1). */
export function withGroupOf(comic: Comic, source: Comic | undefined): Comic {
	return source ? { ...comic, groupId: groupKeyOf(source) } : comic;
}

const STYLE_NAMES: Record<ComicStyle, () => string> = {
	anime: m.styleAnime,
	'classic-marvel': m.styleClassicMarvel,
	'franco-belgian': m.styleFrancoBelgian,
	manga: m.styleManga,
	noir: m.styleNoir,
	'newspaper-strip': m.styleNewspaperStrip,
	watercolour: m.styleWatercolour,
	webtoon: m.styleWebtoon,
	'pop-art': m.stylePopArt,
	'ukiyo-e': m.styleUkiyoE,
	'pencil-sketch': m.stylePencilSketch,
	linocut: m.styleLinocut,
	engraving: m.styleEngraving,
	'pixel-art': m.stylePixelArt,
	'art-nouveau': m.styleArtNouveau,
	risograph: m.styleRisograph,
	crayon: m.styleCrayon,
	graffiti: m.styleGraffiti,
	'stained-glass': m.styleStainedGlass,
	custom: m.styleCustom,
};

/** The translated name of a style, as the user sees it (REQ-295-1, Comic settings). */
export function styleName(style: ComicStyle): string {
	return STYLE_NAMES[style]();
}

/** "Anime · 1 panel" (REQ-295-1): the style and the panel count. */
export function comicMetaLine(comic: Comic): string {
	const panels =
		comic.panels.length === 1 ? m.panelCountOne() : m.panelCount({ count: comic.panels.length });
	return [styleName(comic.style), panels].join(' · ');
}

const plural = (count: number, one: () => string, many: (params: { count: number }) => string) =>
	count === 1 ? one() : many({ count });

/** Joins the parts that have a value, so a zero count is left out. */
const joinParts = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(' · ');

/** "8 panels · 2 characters", or "1 panel" when the comic has no characters (REQ-297-1). */
export function comicCountsLine(comic: Comic): string {
	return joinParts([
		plural(comic.panels.length, m.panelCountOne, m.panelCount),
		comic.characters.length
			? plural(comic.characters.length, m.characterCountOne, m.characterCount)
			: null,
	]);
}

/** "1 caption · 2 lines"; empty when the panel has neither (REQ-297-2). */
export function panelCountsLine({ captions, dialogue }: Pick<Panel, 'captions' | 'dialogue'>) {
	return joinParts([
		captions.length ? plural(captions.length, m.captionCountOne, m.captionCount) : null,
		dialogue.length ? plural(dialogue.length, m.lineCountOne, m.lineCount) : null,
	]);
}

/** "Appears in 1 panel" or "Appears in N panels" (REQ-297-3). */
export function appearsInLabel(count: number): string {
	return plural(count, m.appearsInOne, m.appearsIn);
}

export function getComic(comics: readonly Comic[], comicId: string): Comic | undefined {
	return comics.find((comic) => comic.id === comicId);
}

export function getPanel(
	comics: readonly Comic[],
	comicId: string,
	panelId: string,
): Panel | undefined {
	return getComic(comics, comicId)?.panels.find((panel) => panel.id === panelId);
}

export function getCharacter(
	comics: readonly Comic[],
	comicId: string,
	characterId: string,
): Character | undefined {
	return getComic(comics, comicId)?.characters.find((character) => character.id === characterId);
}

export function getCharacterName(
	comics: readonly Comic[],
	comicId: string,
	characterId: string,
): string | undefined {
	return getCharacter(comics, comicId, characterId)?.name;
}

/**
 * The character's crop from the panel's current image. Crops of a replaced image stay for a
 * restore, so only the ids the panel lists count; an upload lists none (REQ-162-1). A panel
 * saved before the list existed has no list, and its newest crop is the current one.
 */
function currentCropOf(
	panel: Panel | undefined,
	images: readonly CharacterImage[],
): CharacterImage | undefined {
	if (!panel) {
		return undefined;
	}

	const cropIds = panel.imageCropIds;
	return images.findLast(
		(image) => image.panelId === panel.id && (cropIds === undefined || cropIds.includes(image.id)),
	);
}

export function getCharacterImageForPanel(
	comics: readonly Comic[],
	comicId: string,
	panelId: string,
	characterId: string,
): ImageAsset | undefined {
	const panel = getComic(comics, comicId)?.panels.find(({ id }) => id === panelId);
	return currentCropOf(panel, getCharacter(comics, comicId, characterId)?.images ?? [])?.head;
}

/** One stored image per existing panel (the most recent), in panel order. */
export function getCharacterGalleryImages(
	comics: readonly Comic[],
	comicId: string,
	characterId: string,
): {
	id: string;
	panel: Panel;
	number: number;
	head: ImageAsset;
	full: ImageAsset;
	/** The boxes of the last crop fix, if any; they replace the panel image's boxes as the marks. */
	boxes: CharacterImage['boxes'];
	/** True after a crop fix, while its undo step is kept. */
	canUndoFix: boolean;
}[] {
	const comic = getComic(comics, comicId);
	const character = getCharacter(comics, comicId, characterId);
	if (!comic || !character) {
		return [];
	}
	return comic.panels.flatMap((panel, index) => {
		const image = currentCropOf(panel, character.images);
		return image
			? [
					{
						id: image.id,
						panel,
						number: index + 1,
						head: image.head,
						full: image.full,
						boxes: image.boxes,
						canUndoFix: image.previous !== undefined,
					},
				]
			: [];
	});
}

/** The comic's image format; a missing comic reads as the default. */
export function getImageFormat(comics: readonly Comic[], comicId: string): ImageFormat {
	return imageFormatOf({ imageFormat: getComic(comics, comicId)?.imageFormat });
}

/** A comic the user wrote panel by panel, not one the AI made (REQ-524). */
export function isWrittenComic(comics: readonly Comic[], comicId: string): boolean {
	return getComic(comics, comicId)?.written === true;
}

export function getPanelsWithCharachter(
	comics: readonly Comic[],
	comicId: string,
	characterId: string,
): Panel[] | undefined {
	return getComic(comics, comicId)?.panels.filter(({ image }) =>
		primaryVariant(image)?.asset.characters?.some(({ id }) => id === characterId),
	);
}
