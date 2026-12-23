// The domain commands on a comic's characters: their looks, their crops and where they are.
import { Effect, Schema, Struct } from 'effect';
import type {
	CharacterDescription,
	Character,
	CharacterImage,
	ResponsivePanelImage,
} from '#lib/types/comic.ts';
import type { LookChange } from '#lib/features/comics/contracts/character-look.ts';
import { PanelNotFoundError, changeComic } from './comic-repository';

/** The character, or its crop, that a change names isn't there any more. */
export class CharacterImageNotFoundError extends Schema.TaggedError<CharacterImageNotFoundError>()(
	'CharacterImageNotFoundError',
	{ comicId: Schema.String, characterId: Schema.String, imageId: Schema.String },
) {}

/** The character a look change names isn't there, or its look is of the other kind. */
export class CharacterNotFoundError extends Schema.TaggedError<CharacterNotFoundError>()(
	'CharacterNotFoundError',
	{ comicId: Schema.String, characterId: Schema.String },
) {}

/** The crop has no earlier version to go back to. */
export class NoCropFixError extends Schema.TaggedError<NoCropFixError>()('NoCropFixError', {
	comicId: Schema.String,
	imageId: Schema.String,
}) {}

/** Adds a character the user wrote to their comic, in one write (REQ-494-4). */
export const addCharacter = Effect.fn('addCharacter')(function* (
	comicId: string,
	character: Character,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.succeed({ ...comic, characters: [...comic.characters, character] }),
	);
});

/**
 * A character with the look the user changed (#697). Their own words replace the old ones; an
 * AI look takes the edited parts and keeps the rest, and its one-line summary is written from
 * them, so no image request is still told the old look. A change of the other kind is refused.
 */
export const withLook = (character: Character, change: LookChange): Character | null => {
	if (change._tag === 'Written') {
		return character.description === undefined ? { ...character, look: change.look } : null;
	}
	const before = character.description;
	if (before === undefined) {
		return null;
	}
	const { age, hair, eyes, build, top, bottom, footwear } = change.parts;
	const facialFeatures = {
		...before.facialFeatures,
		hairStyleAndColor: hair,
		eyeColorAndShape: eyes,
	};
	const defaultOutfit = { ...before.defaultOutfit, top, bottom, footwear };
	const wearing = [top, bottom, footwear, ...defaultOutfit.accessories].join(', ');
	return {
		...character,
		description: {
			...before,
			apparentAge: age,
			bodyType: build,
			facialFeatures,
			defaultOutfit,
			masterVisualPrompt: `${character.name}: ${age}, ${before.gender}, ${before.ethnicityOrSpecies}. Hair: ${hair}. Eyes: ${eyes}. Build: ${build}. Wearing ${wearing}.`,
		},
	};
};

/** Changes a character's look, in one write (#697). Later images are drawn from it. */
export const changeCharacterLook = Effect.fn('changeCharacterLook')(function* (
	comicId: string,
	characterId: string,
	change: LookChange,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const character = comic.characters.find(({ id }) => id === characterId);
			const changed = character === undefined ? null : withLook(character, change);
			if (changed === null) {
				return yield* new CharacterNotFoundError({ comicId, characterId });
			}
			return {
				...comic,
				characters: comic.characters.map((existing) =>
					existing.id === characterId ? changed : existing,
				),
			};
		}),
	);
});

/** A character whose look the request's instruction changed (REQ-412-2). */
export type CharacterLook = { readonly id: string; readonly description: CharacterDescription };

/** The head and full-body crops of one version of a character image (REQ-228-1). */
export type CharacterCrops = Pick<CharacterImage, 'head' | 'full' | 'boxes'>;

/** Runs `change` on one character image, or fails when the comic doesn't have it. */
const changeCharacterImage = (
	comicId: string,
	characterId: string,
	imageId: string,
	change: (image: CharacterImage) => Effect.Effect<CharacterImage, NoCropFixError>,
) =>
	changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const image = comic.characters
				.find(({ id }) => id === characterId)
				?.images.find(({ id }) => id === imageId);
			if (!image) {
				return yield* new CharacterImageNotFoundError({ comicId, characterId, imageId });
			}
			const next = yield* change(image);
			return {
				...comic,
				characters: comic.characters.map((character) =>
					character.id === characterId
						? {
								...character,
								images: character.images.map((each) => (each.id === imageId ? next : each)),
							}
						: character,
				),
			};
		}),
	);

/**
 * Gives a crop its fixed version (REQ-219-1). The version it replaces becomes the one step of
 * undo, and the one before that goes (REQ-219-2).
 */
export const setCharacterCrop = Effect.fn('setCharacterCrop')(function* (
	comicId: string,
	characterId: string,
	imageId: string,
	crops: CharacterCrops,
) {
	yield* changeCharacterImage(comicId, characterId, imageId, (image) =>
		Effect.succeed({
			id: image.id,
			panelId: image.panelId,
			...crops,
			previous: Struct.pick(image, ['head', 'full', 'boxes']),
		}),
	);
});

/** Brings back the crop's version before its last fix; there is no redo (REQ-219-2). */
export const undoCharacterCropFix = Effect.fn('undoCharacterCropFix')(function* (
	comicId: string,
	characterId: string,
	imageId: string,
) {
	yield* changeCharacterImage(comicId, characterId, imageId, (image) =>
		image.previous
			? Effect.succeed({ id: image.id, panelId: image.panelId, ...image.previous })
			: Effect.fail(new NoCropFixError({ comicId, imageId })),
	);
});

/** A panel image without `characterId` among those it places. */
const unplaced = (image: ResponsivePanelImage, characterId: string): ResponsivePanelImage => {
	const without = (variant: NonNullable<ResponsivePanelImage['portrait']>) =>
		variant.characters
			? { ...variant, characters: variant.characters.filter(({ id }) => id !== characterId) }
			: variant;
	return {
		...image,
		...(image.portrait && { portrait: without(image.portrait) }),
		...(image.landscape && { landscape: without(image.landscape) }),
	};
};

/**
 * Says a crop isn't the character (REQ-497): the character's crops from that panel go, and
 * the panel's image no longer places them, so the panel leaves their card, their lines show
 * no head, and it isn't offered as their reference.
 */
export const removeCharacterMark = Effect.fn('removeCharacterMark')(function* (
	comicId: string,
	characterId: string,
	imageId: string,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const image = comic.characters
				.find(({ id }) => id === characterId)
				?.images.find(({ id }) => id === imageId);
			if (!image) {
				return yield* new CharacterImageNotFoundError({ comicId, characterId, imageId });
			}
			const panelId = image.panelId;
			const gone = new Set(
				comic.characters
					.find(({ id }) => id === characterId)
					?.images.filter((each) => each.panelId === panelId)
					.map(({ id }) => id),
			);
			return {
				...comic,
				panels: comic.panels.map((panel) =>
					panel.id === panelId
						? {
								...panel,
								...(panel.image && { image: unplaced(panel.image, characterId) }),
								...(panel.imageCropIds && {
									imageCropIds: panel.imageCropIds.filter((id) => !gone.has(id)),
								}),
								...(panel.previousImage && {
									previousImage: {
										image: unplaced(panel.previousImage.image, characterId),
										cropIds: panel.previousImage.cropIds.filter((id) => !gone.has(id)),
									},
								}),
							}
						: panel,
				),
				characters: comic.characters.map((character) =>
					character.id === characterId
						? { ...character, images: character.images.filter(({ id }) => !gone.has(id)) }
						: character,
				),
			};
		}),
	);
});

/** A new character, added to the comic and to the panel it was made on, in one write (#755). */
export const addCastCharacter = Effect.fn('addCastCharacter')(function* (
	comicId: string,
	panelId: string,
	character: Character,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!comic.panels.some(({ id }) => id === panelId)) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			return {
				...comic,
				characters: [...comic.characters, character],
				panels: comic.panels.map((panel) =>
					panel.id === panelId
						? { ...panel, characterIds: [...(panel.characterIds ?? []), character.id] }
						: panel,
				),
			};
		}),
	);
});
