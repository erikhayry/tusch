// A character's crop, fixed, undone or removed (REQ-219, REQ-497). Each runs inside the asset
// workflow: a fix stages its new crops and deletes them if the write fails, and every change
// deletes the files no comic refers to any more (REQ-219-3).
import { Effect } from 'effect';
import { ImageCrop } from '#lib/client/crop.ts';
import {
	removeCharacterMark,
	setCharacterCrop,
	undoCharacterCropFix,
} from '#lib/features/comics/client/character-commands.ts';
import { runAssetWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
import type { CharacterBoxes } from '#lib/types/comic.ts';

/** Cuts the head and full-body crops at `boxes` from the panel image, and keeps them. */
export const saveCropFix = (
	comicId: string,
	characterId: string,
	imageId: string,
	source: Blob,
	boxes: CharacterBoxes,
) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const cropper = yield* ImageCrop;
			const cut = (box: CharacterBoxes['head']) =>
				Effect.map(Effect.flatMap(cropper.crop(source, box), stage), (src) => ({
					src,
					width: Math.max(1, Math.round(box.width)),
					height: Math.max(1, Math.round(box.height)),
				}));
			const head = yield* cut(boxes.head);
			const full = yield* cut(boxes.full);
			yield* setCharacterCrop(comicId, characterId, imageId, { head, full, boxes });
		}),
	);

export const undoCropFix = (comicId: string, characterId: string, imageId: string) =>
	runAssetWorkflow(() => undoCharacterCropFix(comicId, characterId, imageId));

export const removeMark = (comicId: string, characterId: string, imageId: string) =>
	runAssetWorkflow(() => removeCharacterMark(comicId, characterId, imageId));
