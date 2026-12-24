import { Effect, Struct } from 'effect';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { ImageCrop } from '#lib/client/crop.ts';
import { Ids } from '#lib/client/ids.ts';
import {
	type CharacterCrop,
	keepPanelImage,
	removePanelImage,
	restorePanelImage,
	setPanelImage,
	setPanelVariants,
} from '#lib/features/comics/client/panel-image-commands.ts';
import { type CharacterLook } from '#lib/features/comics/client/character-commands.ts';
import {
	ComicNotFoundError,
	ComicRepository,
	PanelNotFoundError,
} from '#lib/features/comics/client/comic-repository.ts';
import {
	runAssetWorkflow,
	type Stage,
} from '#lib/features/comics/client/workflows/asset-workflow.ts';
import { imageBlob, storeImage } from '#lib/features/comics/client/workflows/save-new-comic.ts';
import type { Comic, ImageVariant, ResponsivePanelImage } from '#lib/types/comic.ts';

/** The variant the characters are cropped from: the portrait one, or else the landscape one. */
const cropSource = (image: ResponsivePanelImage | undefined) => image?.portrait ?? image?.landscape;

/** The comic and its panel, or the error that says which is missing. */
export const findPanel = Effect.fn('findPanel')(function* (comicId: string, panelId: string) {
	const comic = (yield* (yield* ComicRepository).all).find(({ id }) => id === comicId);
	if (!comic) {
		return yield* new ComicNotFoundError({ comicId });
	}
	const panel = comic.panels.find(({ id }) => id === panelId);
	if (!panel) {
		return yield* new PanelNotFoundError({ comicId, panelId });
	}
	return { comic, panel };
});

/**
 * Crops each character the comic has from `source`, at the boxes `variant` holds, and stages
 * the crops. The AI can name a character the comic doesn't have; that one is skipped.
 */
const cropCharacters = Effect.fn('cropCharacters')(function* (
	comic: Comic,
	panelId: string,
	variant: NonNullable<ReturnType<typeof cropSource>>,
	source: Blob,
	stage: Stage,
) {
	const cropper = yield* ImageCrop;
	const ids = yield* Ids;
	const crops: CharacterCrop[] = [];
	for (const position of variant.characters ?? []) {
		if (comic.characters.some(({ id }) => id === position.id)) {
			const storeCrop = (box: typeof position.head) =>
				Effect.map(Effect.flatMap(cropper.crop(source, box), stage), (src) => ({
					src,
					width: Math.max(1, Math.round(box.width)),
					height: Math.max(1, Math.round(box.height)),
				}));
			crops.push({
				characterId: position.id,
				image: {
					id: yield* ids.next,
					panelId,
					head: yield* storeCrop(position.head),
					full: yield* storeCrop(position.full),
				},
			});
		}
	}
	return crops;
});

/**
 * Keeps a panel image the server made (REQ-015, REQ-025): its variants go into OPFS, each
 * character the comic has is cropped from it, and one write commits it all. If the write
 * fails, every file it stored is deleted again.
 *
 * With `keepLandscape`, a portrait drawn alone keeps the landscape the panel had (#883), which
 * is out of date from then on: `landscapeOf` names the picture it was drawn to match.
 */
export const savePanelImage = (
	comicId: string,
	panelId: string,
	image: ResponsivePanelImage,
	looks: ReadonlyArray<CharacterLook>,
	keepLandscape = false,
) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const { comic, panel } = yield* findPanel(comicId, panelId);
			const made = yield* storeImage(image, stage);
			const old = panel.image;
			const stored: ResponsivePanelImage =
				keepLandscape && old?.landscape && made.portrait && !made.landscape
					? {
							...made,
							landscape: old.landscape,
							// One made in the same request as its portrait matched that portrait; one with
							// no portrait matched only itself.
							landscapeOf: old.landscapeOf ?? old.portrait?.src ?? old.landscape.src,
						}
					: made;
			const source = cropSource(image);
			const crops = source
				? yield* cropCharacters(comic, panelId, source, yield* imageBlob(source.src), stage)
				: [];
			// A comic the user wrote keeps the looks they typed (REQ-524-7).
			yield* setPanelImage(comicId, panelId, stored, crops, comic.written ? [] : looks);
		}),
	);

/**
 * Adds the variant a panel's image lacked (REQ-279-1): the other one stays the same file.
 * When the new variant is the one the characters are cropped from, they are cropped again
 * from it, and the old crops go (REQ-279-3).
 */
export const savePanelVariant = (
	comicId: string,
	panelId: string,
	variant: ImageVariant,
	made: ResponsivePanelImage,
) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const { comic, panel } = yield* findPanel(comicId, panelId);
			const stored = yield* storeImage(made, stage);
			const asset = stored[variant];
			const sent = made[variant];
			if (!asset || !sent) {
				// The server answered with a variant other than the one asked for: nothing to add.
				return yield* setPanelVariants(comicId, panelId, panel.image ?? stored, null);
			}
			// A variant drawn from the other one matches it (#883): a new landscape names the
			// portrait it was drawn from, and a portrait drawn from the landscape leaves no mark.
			const kept = panel.image && Struct.omit(panel.image, ['landscapeOf']);
			const image: ResponsivePanelImage = kept
				? {
						...kept,
						[variant]: asset,
						...(variant === 'landscape' && kept.portrait && { landscapeOf: kept.portrait.src }),
					}
				: stored;
			const recrop = cropSource(image)?.src === asset.src;
			const crops = recrop
				? yield* cropCharacters(comic, panelId, sent, yield* imageBlob(sent.src), stage)
				: null;
			yield* setPanelVariants(comicId, panelId, image, crops);
		}),
	);

/**
 * Takes one of a panel image's two variants away (REQ-279-2); its file goes once the write
 * is made, and nothing is kept to restore. When it was the variant the characters were
 * cropped from, they are cropped again from the one left (REQ-279-3).
 */
export const removePanelVariant = (comicId: string, panelId: string, variant: ImageVariant) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const { comic, panel } = yield* findPanel(comicId, panelId);
			const image = panel.image;
			// The last variant is never removed alone: that is "Remove image" (REQ-017).
			if (!image?.[variant] || !image[variant === 'portrait' ? 'landscape' : 'portrait']) {
				return;
			}
			const kept = Struct.omit(image, [variant]);
			const source = cropSource(kept);
			// A bundled picture has no stored file to crop from, so its crops stay.
			const recrop =
				source !== undefined &&
				cropSource(image)?.src !== source.src &&
				!source.src.startsWith('/');
			const crops =
				recrop && source
					? yield* cropCharacters(
							comic,
							panelId,
							source,
							yield* (yield* AssetStore).read(source.src),
							stage,
						)
					: null;
			yield* setPanelVariants(comicId, panelId, kept, crops);
		}),
	);

/** Takes a panel's whole image away, with its undo step, and deletes their files (REQ-017). */
export const removePanelImageFiles = (comicId: string, panelId: string) =>
	runAssetWorkflow(() => removePanelImage(comicId, panelId));

/** Brings the previous image back and deletes the replaced one's files (REQ-048, REQ-049). */
export const restorePreviousImage = (comicId: string, panelId: string) =>
	runAssetWorkflow(() => restorePanelImage(comicId, panelId));

/** Keeps the new image and deletes the previous one's files (#757). */
export const keepNewImage = (comicId: string, panelId: string) =>
	runAssetWorkflow(() => keepPanelImage(comicId, panelId));
