// The domain commands on a panel's image: a new one, its formats, its last version and its approval.
import { Effect, Schema, Struct } from 'effect';
import type { CharacterImage, Panel, ResponsivePanelImage } from '#lib/types/comic.ts';
import type { CharacterLook } from './character-commands';
import { PanelNotFoundError, changeComic } from './comic-repository';

/** The panel has no image kept to restore. */
export class NoPreviousImageError extends Schema.TaggedError<NoPreviousImageError>()(
	'NoPreviousImageError',
	{ comicId: Schema.String, panelId: Schema.String },
) {}

/** A crop of one character from a new panel image (REQ-015). */
export type CharacterCrop = { readonly characterId: string; readonly image: CharacterImage };

/**
 * Gives a panel its new image, the crops of its characters and the looks its instruction
 * changed, in one write (REQ-015, REQ-016, REQ-412-2). The image it replaces becomes the one
 * step of undo; the one before goes, and its crops with it. A look only changes a character
 * the AI described: one the user wrote keeps their words (REQ-524-7).
 */
export const setPanelImage = Effect.fn('setPanelImage')(function* (
	comicId: string,
	panelId: string,
	image: ResponsivePanelImage,
	crops: ReadonlyArray<CharacterCrop>,
	looks: ReadonlyArray<CharacterLook>,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const dropped = new Set(panel.previousImage?.cropIds ?? []);
			const next: Panel = {
				...Struct.omit(panel, ['previousImage']),
				image,
				imageCropIds: crops.map(({ image: crop }) => crop.id),
				...(panel.image && {
					previousImage: { image: panel.image, cropIds: panel.imageCropIds ?? [] },
				}),
			};
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => {
					const look = looks.find(({ id }) => id === character.id);
					return {
						...character,
						...(look && character.description && { description: look.description }),
						images: [
							...character.images.filter(({ id }) => !dropped.has(id)),
							...crops
								.filter(({ characterId }) => characterId === character.id)
								.map(({ image: crop }) => crop),
						],
					};
				}),
			};
		}),
	);
});

/**
 * Gives a panel's image a variant it lacked, or takes one of two away (REQ-279-1,
 * REQ-279-2), in one write. Nothing becomes a step of undo: the other variant stays as it
 * was. `crops` is set when the variant the crops come from changed; they then replace the
 * crops of the panel's image (REQ-279-3).
 */
export const setPanelVariants = Effect.fn('setPanelVariants')(function* (
	comicId: string,
	panelId: string,
	image: ResponsivePanelImage,
	crops: ReadonlyArray<CharacterCrop> | null,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			if (crops === null) {
				return {
					...comic,
					panels: comic.panels.map((existing) =>
						existing.id === panelId ? { ...existing, image } : existing,
					),
				};
			}
			const dropped = new Set(panel.imageCropIds ?? []);
			const next: Panel = {
				...panel,
				image,
				imageCropIds: crops.map(({ image: crop }) => crop.id),
			};
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => ({
					...character,
					images: [
						...character.images.filter(({ id }) => !dropped.has(id)),
						...crops
							.filter(({ characterId }) => characterId === character.id)
							.map(({ image: crop }) => crop),
					],
				})),
			};
		}),
	);
});

/**
 * Takes a panel's image away (REQ-017), with the one kept to restore and every crop made
 * from the panel: nothing is left to undo.
 */
export const removePanelImage = Effect.fn('removePanelImage')(function* (
	comicId: string,
	panelId: string,
) {
	yield* changeComic(comicId, (comic) =>
		comic.panels.some(({ id }) => id === panelId)
			? Effect.succeed({
					...comic,
					panels: comic.panels.map((panel) =>
						panel.id === panelId
							? Struct.omit(panel, ['image', 'imageCropIds', 'previousImage'])
							: panel,
					),
					characters: comic.characters.map((character) => ({
						...character,
						images: character.images.filter((image) => image.panelId !== panelId),
					})),
				})
			: Effect.fail(new PanelNotFoundError({ comicId, panelId })),
	);
});

/**
 * Brings a panel's previous image back with its crops (REQ-048, REQ-049). The image it
 * replaces goes, crops and all: there is one step of undo, and no redo.
 */
export const restorePanelImage = Effect.fn('restorePanelImage')(function* (
	comicId: string,
	panelId: string,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const previous = panel.previousImage;
			if (!previous) {
				return yield* new NoPreviousImageError({ comicId, panelId });
			}
			const dropped = new Set(panel.imageCropIds ?? []);
			const next: Panel = {
				...Struct.omit(panel, ['previousImage']),
				image: previous.image,
				imageCropIds: previous.cropIds,
			};
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => ({
					...character,
					images: character.images.filter(({ id }) => !dropped.has(id)),
				})),
			};
		}),
	);
});

/** The panel has no image to approve. */
export class NoPanelImageError extends Schema.TaggedError<NoPanelImageError>()(
	'NoPanelImageError',
	{ comicId: Schema.String, panelId: Schema.String },
) {}

/** The file an approval names: the portrait, or the landscape of an image with no portrait. */
const approvable = (image: ResponsivePanelImage) => (image.portrait ?? image.landscape)?.src;

/**
 * Marks panels' images as approved by the user, in one write (#881): one from its check, or
 * with "Approve all" every portrait that waits (#882).
 */
export const approvePanelImages = Effect.fn('approvePanelImages')(function* (
	comicId: string,
	panelIds: ReadonlyArray<string>,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const approvals = new Map<string, Panel>();
			for (const panelId of panelIds) {
				const panel = comic.panels.find(({ id }) => id === panelId);
				if (!panel) {
					return yield* new PanelNotFoundError({ comicId, panelId });
				}
				const approved = panel.image && approvable(panel.image);
				if (!panel.image || approved === undefined) {
					return yield* new NoPanelImageError({ comicId, panelId });
				}
				approvals.set(panelId, { ...panel, image: { ...panel.image, approved } });
			}
			return {
				...comic,
				panels: comic.panels.map((existing) => approvals.get(existing.id) ?? existing),
			};
		}),
	);
});

/**
 * Keeps a panel's new image and lets the previous one go, crops and all, in one write: a kids
 * comic's "Keep the new one" after a redraw (#757).
 */
export const keepPanelImage = Effect.fn('keepPanelImage')(function* (
	comicId: string,
	panelId: string,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const previous = panel.previousImage;
			if (!previous) {
				return yield* new NoPreviousImageError({ comicId, panelId });
			}
			const dropped = new Set(previous.cropIds);
			const next: Panel = Struct.omit(panel, ['previousImage']);
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => ({
					...character,
					images: character.images.filter(({ id }) => !dropped.has(id)),
				})),
			};
		}),
	);
});
