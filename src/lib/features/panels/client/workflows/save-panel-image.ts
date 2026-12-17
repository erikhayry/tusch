import { Effect } from 'effect';
import { ImageCrop } from '#lib/client/crop.ts';
import { Ids } from '#lib/client/ids.ts';
import {
	type CharacterCrop,
	type CharacterLook,
	ComicNotFoundError,
	ComicRepository,
	PanelNotFoundError,
	setPanelImage,
} from '#lib/features/comics/client/comic-commands.ts';
import { runAssetWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
import { imageBlob, storeImage } from '#lib/features/comics/client/workflows/save-new-comic.ts';
import type { ResponsivePanelImage } from '#lib/types/comic.ts';

/**
 * Keeps a panel image the server made (REQ-015, REQ-025): its variants go into OPFS, each
 * character the comic has is cropped from the portrait variant (or the landscape one when
 * that is all there is), and one write commits it all. If the write fails, every file it
 * stored is deleted again.
 */
export const savePanelImage = (
	comicId: string,
	panelId: string,
	image: ResponsivePanelImage,
	looks: ReadonlyArray<CharacterLook>,
) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const comic = (yield* (yield* ComicRepository).all).find(({ id }) => id === comicId);
			if (!comic) {
				return yield* new ComicNotFoundError({ comicId });
			}
			if (!comic.panels.some(({ id }) => id === panelId)) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const cropper = yield* ImageCrop;
			const ids = yield* Ids;
			const stored = yield* storeImage(image, stage);
			const primary = image.portrait ?? image.landscape;
			const source = primary ? yield* imageBlob(primary.src) : null;
			const crops: CharacterCrop[] = [];
			// The AI can name a character the comic doesn't have; that one is skipped.
			for (const position of primary?.characters ?? []) {
				if (source && comic.characters.some(({ id }) => id === position.id)) {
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
			// A comic the user wrote keeps the looks they typed (REQ-524-7).
			yield* setPanelImage(comicId, panelId, stored, crops, comic.written ? [] : looks);
		}),
	);
