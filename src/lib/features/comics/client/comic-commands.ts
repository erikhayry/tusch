import { z } from 'zod';
import type { CharacterLook } from '#lib/features/comics/contracts/characterLook.ts';
import {
	emptyPage,
	insertPanelIn,
	isEmptyPage,
	layoutPage,
	movePanelIn,
	removePanelIn,
	storedPagesOf,
	withPages,
	type PanelDestination,
} from '#lib/types/comic-pages.ts';
import type {
	Character,
	CharacterImage,
	Comic,
	BoxLooks,
	Dialogue,
	ImageFormat,
	ImageVariant,
	PageLayout,
	Panel,
	PanelImageAsset,
	ResponsivePanelImage,
} from '#lib/types/index.ts';
import {
	localComicStorage,
	serializeComicSnapshot,
	type ComicSnapshotStorage,
} from './comic-persistence';
import { bootstrapComics } from './bootstrap';
import { comicStore, type ComicStoreState } from './comic-store.svelte';

const CommandFailureCodeSchema = z.enum([
	'comic-not-found',
	'panel-not-found',
	'character-not-found',
	'image-not-found',
	'invalid-image',
	'invalid-index',
	'page-not-found',
	'page-not-empty',
	'storage-failed',
]);

export type CommandFailureCode = z.infer<typeof CommandFailureCodeSchema>;
/** Use these instead of string literals so a misspelt code fails to compile. */
export const CommandFailureCodes = CommandFailureCodeSchema.enum;

export type CommandFailure = { ok: false; code: CommandFailureCode; message: string };
export type CommandResult = { ok: true } | CommandFailure;
type Outcome<T> = { ok: true; value: T } | CommandFailure;

export interface ComicCommandDeps {
	store: ComicStoreState;
	storage: ComicSnapshotStorage;
	/** Runs before every command so writes never replace comics that were not loaded yet. */
	ensureLoaded?: () => void;
}

function ok<T>(value: T): Outcome<T> {
	return { ok: true, value };
}

function fail(code: CommandFailureCode, message: string): CommandFailure {
	return { ok: false, code, message };
}

function isIndex<T>(items: readonly T[], index: number): boolean {
	return Number.isInteger(index) && index >= 0 && index < items.length;
}

/** The panel before the new one in the comic, or the one after it when the new one goes in front. */
function neighbourOf(panels: readonly Panel[], index: number) {
	const before = index === 0;
	const id = panels[before ? 0 : index - 1]?.id;
	return id === undefined ? undefined : { id, before };
}

function updatePanel(
	comic: Comic,
	panelId: string,
	change: (panel: Panel) => Outcome<Panel>,
): Outcome<Comic> {
	const panel = comic.panels.find(({ id }) => id === panelId);
	if (!panel) {
		return fail(CommandFailureCodes['panel-not-found'], `Panel ${panelId} not found`);
	}

	const next = change(panel);
	if (!next.ok) {
		return next;
	}

	return ok({
		...comic,
		panels: comic.panels.map((current) => (current.id === panelId ? next.value : current)),
	});
}

function updateCharacter(
	comic: Comic,
	characterId: string,
	change: (character: Character) => Outcome<Character>,
): Outcome<Comic> {
	const character = comic.characters.find(({ id }) => id === characterId);
	if (!character) {
		return fail(CommandFailureCodes['character-not-found'], `Character ${characterId} not found`);
	}

	const next = change(character);
	if (!next.ok) {
		return next;
	}

	return ok({
		...comic,
		characters: comic.characters.map((current) =>
			current.id === characterId ? next.value : current,
		),
	});
}

/** Adds each crop to its character; the crops are new, so they never clash with existing ones. */
function addCropImages(
	comic: Outcome<Comic>,
	cropImages: readonly { characterId: string; image: CharacterImage }[],
): Outcome<Comic> {
	return cropImages.reduce<Outcome<Comic>>(
		(current, { characterId, image: characterImage }) =>
			current.ok
				? updateCharacter(current.value, characterId, (character) =>
						ok({ ...character, images: [...character.images, characterImage] }),
					)
				: current,
		comic,
	);
}

/**
 * Sets the description of each character the looks name. A look for an unknown character is
 * skipped rather than failing the whole image (REQ-412-2).
 */
function applyCharacterLooks(
	comic: Outcome<Comic>,
	looks: readonly CharacterLook[],
): Outcome<Comic> {
	if (!comic.ok) {
		return comic;
	}

	return ok({
		...comic.value,
		characters: comic.value.characters.map((character) => {
			const look = looks.find(({ id }) => id === character.id);
			return look ? { ...character, description: look.description } : character;
		}),
	});
}

/** The panel image with the character taken out of each variant that marks it. */
function withoutCharacterMark(
	image: ResponsivePanelImage,
	characterId: string,
): ResponsivePanelImage {
	const unmark = (asset: PanelImageAsset): PanelImageAsset => ({
		...asset,
		characters: asset.characters?.filter(({ id }) => id !== characterId),
	});

	return {
		...image,
		...(image.portrait && { portrait: unmark(image.portrait) }),
		...(image.landscape && { landscape: unmark(image.landscape) }),
	};
}

function updateCharacterImage(
	comic: Comic,
	characterId: string,
	imageId: string,
	change: (image: CharacterImage) => Outcome<CharacterImage>,
): Outcome<Comic> {
	return updateCharacter(comic, characterId, (character) => {
		const image = character.images.find(({ id }) => id === imageId);
		if (!image) {
			return fail('image-not-found', `Character image ${imageId} not found`);
		}

		const next = change(image);
		if (!next.ok) {
			return next;
		}

		return ok({
			...character,
			images: character.images.map((current) => (current.id === imageId ? next.value : current)),
		});
	});
}

export function createComicCommands({ store, storage, ensureLoaded }: ComicCommandDeps) {
	/** Current comics, loading persisted state first so a write never drops unloaded comics. */
	function current(): Comic[] {
		ensureLoaded?.();
		return store.comics;
	}

	function commit(transition: Outcome<Comic[]>): CommandResult {
		if (!transition.ok) {
			return transition;
		}

		try {
			storage.write(serializeComicSnapshot(transition.value));
		} catch (error) {
			return fail(
				CommandFailureCodes['storage-failed'],
				error instanceof Error ? error.message : 'Could not save comics',
			);
		}

		store.replace(transition.value);
		return { ok: true };
	}

	function updateComic(comicId: string, change: (comic: Comic) => Outcome<Comic>): CommandResult {
		const comics = current();
		const comic = comics.find(({ id }) => id === comicId);
		if (!comic) {
			return commit(fail(CommandFailureCodes['comic-not-found'], `Comic ${comicId} not found`));
		}

		const next = change(comic);
		if (!next.ok) {
			return commit(next);
		}

		return commit(ok(comics.map((current) => (current.id === comicId ? next.value : current))));
	}

	const commands = {
		addComic(comic: Comic): CommandResult {
			const comics = current();
			const exists = comics.some(({ id }) => id === comic.id);

			return commit(
				ok(
					exists
						? comics.map((current) => (current.id === comic.id ? comic : current))
						: [...comics, comic],
				),
			);
		},

		deleteComic(comicId: string): CommandResult {
			const comics = current();
			if (!comics.some(({ id }) => id === comicId)) {
				return commit(fail(CommandFailureCodes['comic-not-found'], `Comic ${comicId} not found`));
			}

			return commit(ok(comics.filter(({ id }) => id !== comicId)));
		},

		/** Adds the panel next to its neighbour in the comic; the pages place it (REQ-593-9, REQ-593-10). */
		insertPanel(comicId: string, panel: Panel, index: number): CommandResult {
			return updateComic(comicId, (comic) => {
				if (!Number.isInteger(index) || index < 0 || index > comic.panels.length) {
					return fail(CommandFailureCodes['invalid-index'], `Panel index ${index} is out of range`);
				}

				const pages = insertPanelIn(
					storedPagesOf(comic),
					panel.id,
					neighbourOf(comic.panels, index),
				);
				return ok(
					withPages(
						{
							...comic,
							panels: [...comic.panels.slice(0, index), panel, ...comic.panels.slice(index)],
						},
						pages,
					),
				);
			});
		},

		deletePanel(comicId: string, panelId: string): CommandResult {
			return updateComic(comicId, (comic) => {
				if (!comic.panels.some(({ id }) => id === panelId)) {
					return fail(CommandFailureCodes['panel-not-found'], `Panel ${panelId} not found`);
				}

				// Same update as the panel removal so the crops and the panel go in one commit;
				// the asset workflow then deletes the crop files that are no longer referenced.
				// Its slot stays, empty (REQ-496-4).
				const removed = withPages(
					{ ...comic, panels: comic.panels.filter(({ id }) => id !== panelId) },
					removePanelIn(storedPagesOf(comic), panelId),
				);
				return ok({
					...removed,
					characters: comic.characters.map((character) => ({
						...character,
						images: character.images.filter((image) => image.panelId !== panelId),
					})),
				});
			});
		},

		/** Moves a panel to a slot or the side of a page; a slot's panel swaps places with it (REQ-593). */
		movePanel(comicId: string, panelId: string, destination: PanelDestination): CommandResult {
			return updateComic(comicId, (comic) => {
				const pages = storedPagesOf(comic);
				if (!comic.panels.some(({ id }) => id === panelId)) {
					return fail(CommandFailureCodes['panel-not-found'], `Panel ${panelId} not found`);
				}
				const target = pages[destination.page - 1];
				if (!target) {
					return fail(CommandFailureCodes['page-not-found'], `Page ${destination.page} not found`);
				}
				if ('slot' in destination && destination.slot > target.slots.length) {
					return fail(
						CommandFailureCodes['invalid-index'],
						`Page ${destination.page} has no slot ${destination.slot}`,
					);
				}

				return ok(withPages(comic, movePanelIn(pages, panelId, destination)));
			});
		},

		/** Adds an empty page after the last one (REQ-593-7). */
		addPage(comicId: string): CommandResult {
			return updateComic(comicId, (comic) =>
				ok(withPages(comic, [...storedPagesOf(comic), emptyPage()])),
			);
		},

		/** Deletes a page only when nothing is on it, slot or side (REQ-593-8). */
		deletePage(comicId: string, pageNumber: number): CommandResult {
			return updateComic(comicId, (comic) => {
				const pages = storedPagesOf(comic);
				const page = pages[pageNumber - 1];
				if (!page) {
					return fail(CommandFailureCodes['page-not-found'], `Page ${pageNumber} not found`);
				}
				if (!isEmptyPage(page)) {
					return fail(CommandFailureCodes['page-not-empty'], `Page ${pageNumber} holds panels`);
				}

				return ok(
					withPages(
						comic,
						pages.filter((_, index) => index !== pageNumber - 1),
					),
				);
			});
		},

		/** Adds a character the user wrote (REQ-494); it has no images until a panel shows it. */
		addCharacter(comicId: string, character: Character): CommandResult {
			return updateComic(comicId, (comic) =>
				ok({ ...comic, characters: [...comic.characters, character] }),
			);
		},

		editTitle(comicId: string, title: string): CommandResult {
			return updateComic(comicId, (comic) => ok({ ...comic, title }));
		},

		/** Applies to every panel image made from now on; existing images keep their variants. */
		setImageFormat(comicId: string, imageFormat: ImageFormat): CommandResult {
			return updateComic(comicId, (comic) => ok({ ...comic, imageFormat }));
		},

		/** Picks the look of captions and of speech bubbles, each from any preset style (REQ-498-1). */
		setBoxLooks(comicId: string, boxLooks: BoxLooks): CommandResult {
			return updateComic(comicId, (comic) => ok({ ...comic, boxLooks }));
		},

		/**
		 * Sets each page's layout, in page order (REQ-496-1). Panels keep their slots; those that
		 * no longer fit move to the side, so no panel moves to another page (REQ-593-1).
		 */
		setPages(comicId: string, layouts: PageLayout[]): CommandResult {
			return updateComic(comicId, (comic) => {
				const pages = storedPagesOf(comic);
				if (layouts.length !== pages.length) {
					return fail(
						CommandFailureCodes['invalid-index'],
						`Expected ${pages.length} page layouts, got ${layouts.length}`,
					);
				}

				return ok(
					withPages(
						comic,
						pages.map((page, index) => layoutPage(page, layouts[index] ?? page.layout)),
					),
				);
			});
		},

		/** A new cover replaces the old one, which is kept as the one restore point (REQ-413-3). */
		replaceCover(comicId: string, cover: ResponsivePanelImage): CommandResult {
			return updateComic(comicId, (comic) => ok({ ...comic, cover, previousCover: comic.cover }));
		},

		/** Adds the variant a cover lacks. Neither makes a restore point, so `previousCover` is kept. */
		setCoverVariant(comicId: string, variant: ImageVariant, asset: PanelImageAsset): CommandResult {
			return updateComic(comicId, (comic) => {
				if (!comic.cover) {
					return fail(CommandFailureCodes['image-not-found'], `Comic ${comicId} has no cover`);
				}

				return ok({ ...comic, cover: { ...comic.cover, [variant]: asset } });
			});
		},

		/** Brings back the cover kept before the latest replacement; the one it replaces goes. */
		restoreCover(comicId: string): CommandResult {
			return updateComic(comicId, (comic) => {
				if (!comic.previousCover) {
					return fail(
						CommandFailureCodes['image-not-found'],
						`Comic ${comicId} has no previous cover`,
					);
				}

				return ok({ ...comic, cover: comic.previousCover, previousCover: undefined });
			});
		},

		/** Removes one variant of a cover that has two (REQ-280-1); the other one stays. */
		removeCoverVariant(comicId: string, variant: ImageVariant): CommandResult {
			return updateComic(comicId, (comic) => {
				if (!comic.cover) {
					return fail(CommandFailureCodes['image-not-found'], `Comic ${comicId} has no cover`);
				}

				const cover: ResponsivePanelImage = { ...comic.cover, [variant]: undefined };
				if (!cover.portrait && !cover.landscape) {
					return fail(
						CommandFailureCodes['image-not-found'],
						`Comic ${comicId} would have no cover`,
					);
				}

				return ok({ ...comic, cover });
			});
		},

		/** Deleting the cover drops the restore point with it (REQ-413-7). */
		removeCover(comicId: string): CommandResult {
			return updateComic(comicId, (comic) =>
				ok({ ...comic, cover: undefined, previousCover: undefined }),
			);
		},

		replacePanelImage(comicId: string, panelId: string, image: Panel['image']): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) => ok({ ...panel, image })),
			);
		},

		/**
		 * Replaces a panel image, appends the character crops taken from it and applies the
		 * looks the image changed, as one aggregate commit.
		 */
		commitPanelImage(
			comicId: string,
			panelId: string,
			image: ResponsivePanelImage,
			characterImages: readonly { characterId: string; image: CharacterImage }[],
			characterLooks: readonly CharacterLook[] = [],
		): CommandResult {
			return updateComic(comicId, (comic) => {
				const withImage = updatePanel(comic, panelId, (panel) =>
					ok({
						...panel,
						image,
						imageCropIds: characterImages.map(({ image: crop }) => crop.id),
						// Only a replacement keeps something to restore; the older one is dropped.
						previousImage: panel.image
							? { image: panel.image, cropIds: panel.imageCropIds ?? [] }
							: undefined,
					}),
				);

				return applyCharacterLooks(addCropImages(withImage, characterImages), characterLooks);
			});
		},

		/**
		 * Sets one variant of a panel image: stores a created one, or removes it when `asset`
		 * is undefined (REQ-279-1, REQ-279-2). Only the portrait variant is the crop source, so
		 * only a change to it passes `cropImages`, which replace the crops. Neither makes a
		 * restore point, so `previousImage` is kept.
		 */
		setPanelImageVariant(
			comicId: string,
			panelId: string,
			variant: ImageVariant,
			asset: PanelImageAsset | undefined,
			cropImages?: readonly { characterId: string; image: CharacterImage }[],
		): CommandResult {
			return updateComic(comicId, (comic) => {
				const panel = comic.panels.find(({ id }) => id === panelId);
				if (!panel) {
					return fail(CommandFailureCodes['panel-not-found'], `Panel ${panelId} not found`);
				}
				if (!panel.image) {
					return fail(CommandFailureCodes['image-not-found'], `Panel ${panelId} has no image`);
				}

				const image: ResponsivePanelImage = { ...panel.image, [variant]: asset };
				if (!image.portrait && !image.landscape) {
					return fail(
						CommandFailureCodes['image-not-found'],
						`Panel ${panelId} would have no image`,
					);
				}

				// The replaced crops leave the characters in the same commit as the new ones.
				const dropped = new Set(panel.imageCropIds ?? []);
				const base: Comic = cropImages
					? {
							...comic,
							characters: comic.characters.map((character) => ({
								...character,
								images: character.images.filter(({ id }) => !dropped.has(id)),
							})),
						}
					: comic;

				const updated = updatePanel(base, panelId, (current) =>
					ok({
						...current,
						image,
						imageCropIds: cropImages
							? cropImages.map(({ image: crop }) => crop.id)
							: current.imageCropIds,
					}),
				);

				return cropImages ? addCropImages(updated, cropImages) : updated;
			});
		},

		/** Also drops every character image cut from the panel, including crops of a replaced image. */
		removePanelImage(comicId: string, panelId: string): CommandResult {
			return updateComic(comicId, (comic) => {
				const updated = updatePanel(comic, panelId, (panel) =>
					ok({ ...panel, image: undefined, imageCropIds: undefined, previousImage: undefined }),
				);
				if (!updated.ok) {
					return updated;
				}

				return ok({
					...updated.value,
					characters: updated.value.characters.map((character) => ({
						...character,
						images: character.images.filter((image) => image.panelId !== panelId),
					})),
				});
			});
		},

		/** Brings back the kept previous image and drops the crops of the image it replaces. */
		restorePanelImage(comicId: string, panelId: string): CommandResult {
			return updateComic(comicId, (comic) => {
				const panel = comic.panels.find(({ id }) => id === panelId);
				if (!panel) {
					return fail(CommandFailureCodes['panel-not-found'], `Panel ${panelId} not found`);
				}
				const previous = panel.previousImage;
				if (!previous) {
					return fail(
						CommandFailureCodes['image-not-found'],
						`Panel ${panelId} has no previous image`,
					);
				}

				const dropped = new Set(panel.imageCropIds ?? []);
				const restored = updatePanel(comic, panelId, (current) =>
					ok({
						...current,
						image: previous.image,
						imageCropIds: previous.cropIds,
						previousImage: undefined,
					}),
				);
				if (!restored.ok) {
					return restored;
				}

				return ok({
					...restored.value,
					characters: restored.value.characters.map((character) => ({
						...character,
						images: character.images.filter(({ id }) => !dropped.has(id)),
					})),
				});
			});
		},

		addCaption(comicId: string, panelId: string, caption: string): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) =>
					ok({ ...panel, captions: [...panel.captions, caption] }),
				),
			);
		},

		editCaption(comicId: string, panelId: string, index: number, value: string): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) => {
					if (!isIndex(panel.captions, index)) {
						return fail(
							CommandFailureCodes['invalid-index'],
							`Caption index ${index} is out of range`,
						);
					}

					return ok({
						...panel,
						captions: panel.captions.map((caption, i) => (i === index ? value : caption)),
					});
				}),
			);
		},

		deleteCaption(comicId: string, panelId: string, index: number): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) => {
					if (!isIndex(panel.captions, index)) {
						return fail(
							CommandFailureCodes['invalid-index'],
							`Caption index ${index} is out of range`,
						);
					}

					return ok({ ...panel, captions: panel.captions.filter((_, i) => i !== index) });
				}),
			);
		},

		/** Adds a line of speech the user wrote for a character (REQ-524). */
		addDialogue(comicId: string, panelId: string, dialogue: Dialogue): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) =>
					ok({ ...panel, dialogue: [...panel.dialogue, dialogue] }),
				),
			);
		},

		/** Changes what happens in a panel the user wrote (REQ-524). */
		editScene(comicId: string, panelId: string, scene: string): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) => ok({ ...panel, visualDescription: scene })),
			);
		},

		editDialogue(comicId: string, panelId: string, index: number, text: string): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) => {
					if (!isIndex(panel.dialogue, index)) {
						return fail(
							CommandFailureCodes['invalid-index'],
							`Dialogue index ${index} is out of range`,
						);
					}

					return ok({
						...panel,
						dialogue: panel.dialogue.map((line, i) => (i === index ? { ...line, text } : line)),
					});
				}),
			);
		},

		deleteDialogue(comicId: string, panelId: string, index: number): CommandResult {
			return updateComic(comicId, (comic) =>
				updatePanel(comic, panelId, (panel) => {
					if (!isIndex(panel.dialogue, index)) {
						return fail(
							CommandFailureCodes['invalid-index'],
							`Dialogue index ${index} is out of range`,
						);
					}

					return ok({ ...panel, dialogue: panel.dialogue.filter((_, i) => i !== index) });
				}),
			);
		},

		addCharacterImage(comicId: string, characterId: string, image: CharacterImage): CommandResult {
			return updateComic(comicId, (comic) =>
				updateCharacter(comic, characterId, (character) =>
					ok({ ...character, images: [...character.images, image] }),
				),
			);
		},

		/**
		 * Replaces both crops of a character image. The version it replaces becomes
		 * the one undo step, so a second fix drops the first fix's previous version.
		 */
		fixCharacterCrop(
			comicId: string,
			characterId: string,
			imageId: string,
			crops: Pick<CharacterImage, 'head' | 'full' | 'boxes'>,
		): CommandResult {
			return updateComic(comicId, (comic) =>
				updateCharacterImage(comic, characterId, imageId, (image) =>
					ok({
						...image,
						head: crops.head,
						full: crops.full,
						boxes: crops.boxes,
						previous: { head: image.head, full: image.full, boxes: image.boxes },
					}),
				),
			);
		},

		/** Brings back the crops and boxes from before the latest fix; the fixed ones go with the commit. */
		undoCharacterCropFix(comicId: string, characterId: string, imageId: string): CommandResult {
			return updateComic(comicId, (comic) =>
				updateCharacterImage(comic, characterId, imageId, (image) => {
					if (!image.previous) {
						return fail('image-not-found', `Character image ${imageId} has no crop fix to undo`);
					}

					return ok({
						...image,
						head: image.previous.head,
						full: image.previous.full,
						boxes: image.previous.boxes,
						previous: undefined,
					});
				}),
			);
		},

		/**
		 * Says the character is not in the panel: drops it from every variant of the panel image
		 * and drops every crop taken from that panel, older ones too, so the thumbnail, the count,
		 * the head beside the lines and the reference all go in one commit.
		 */
		removeCharacterMark(comicId: string, panelId: string, characterId: string): CommandResult {
			return updateComic(comicId, (comic) => {
				const character = comic.characters.find(({ id }) => id === characterId);
				if (!character) {
					return fail(
						CommandFailureCodes['character-not-found'],
						`Character ${characterId} not found`,
					);
				}

				const droppedCropIds = new Set(
					character.images.filter((image) => image.panelId === panelId).map(({ id }) => id),
				);
				const updated = updatePanel(comic, panelId, (panel) =>
					ok({
						...panel,
						image: panel.image && withoutCharacterMark(panel.image, characterId),
						imageCropIds: panel.imageCropIds?.filter((id) => !droppedCropIds.has(id)),
					}),
				);
				if (!updated.ok) {
					return updated;
				}

				return updateCharacter(updated.value, characterId, (current) =>
					ok({
						...current,
						images: current.images.filter(({ panelId: imagePanelId }) => imagePanelId !== panelId),
					}),
				);
			});
		},

		removeCharacterImage(comicId: string, characterId: string, imageId: string): CommandResult {
			return updateComic(comicId, (comic) =>
				updateCharacter(comic, characterId, (character) => {
					if (!character.images.some(({ id }) => id === imageId)) {
						return fail(
							CommandFailureCodes['image-not-found'],
							`Character image ${imageId} not found`,
						);
					}

					return ok({
						...character,
						images: character.images.filter(({ id }) => id !== imageId),
					});
				}),
			);
		},
	};

	return commands;
}

export type ComicCommands = ReturnType<typeof createComicCommands>;

export const comicCommands = createComicCommands({
	store: comicStore,
	storage: localComicStorage,
	ensureLoaded: bootstrapComics,
});

export function expectCommitted(result: CommandResult): void {
	if (!result.ok) {
		throw new Error(result.message);
	}
}
