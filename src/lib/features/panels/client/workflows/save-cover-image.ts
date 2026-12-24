// The cover's image workflows: the cover is made, uploaded, given a variant, removed and
// restored like a panel image, with no character crops (docs/v2/ux-proposal.md, "Cover").
import { Effect, Struct } from 'effect';
import {
	ComicNotFoundError,
	ComicRepository,
} from '#lib/features/comics/client/comic-repository.ts';
import {
	removeCover,
	keepCover,
	restoreCover,
	setCover,
	setCoverVariants,
} from '#lib/features/comics/client/cover-commands.ts';
import { runAssetWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
import { storeImage } from '#lib/features/comics/client/workflows/save-new-comic.ts';
import type { ImageVariant, ResponsivePanelImage } from '#lib/types/comic.ts';
import { stageUpload } from './upload-panel-image';

/** The comic, or the error that says it is gone. */
export const findComic = Effect.fn('findComic')(function* (comicId: string) {
	const comic = (yield* (yield* ComicRepository).all).find(({ id }) => id === comicId);
	if (!comic) {
		return yield* new ComicNotFoundError({ comicId });
	}
	return comic;
});

/** Keeps a cover the server made; the one it replaces can be restored (REQ-413-1). */
export const saveCoverImage = (comicId: string, image: ResponsivePanelImage) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			yield* findComic(comicId);
			yield* setCover(comicId, yield* storeImage(image, stage));
		}),
	);

/** Adds the variant the cover lacked; the other stays the same file (REQ-280-1). */
export const saveCoverVariant = (
	comicId: string,
	variant: ImageVariant,
	made: ResponsivePanelImage,
) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const { cover } = yield* findComic(comicId);
			const stored = yield* storeImage(made, stage);
			const asset = stored[variant];
			yield* setCoverVariants(
				comicId,
				asset && cover ? { ...cover, [variant]: asset } : (cover ?? stored),
			);
		}),
	);

/** Takes one of the cover's two variants away; its file goes once the write is made. */
export const removeCoverVariant = (comicId: string, variant: ImageVariant) =>
	runAssetWorkflow(() =>
		Effect.gen(function* () {
			const { cover } = yield* findComic(comicId);
			// The last variant is never removed alone: that is "Delete Cover".
			if (!cover?.[variant] || !cover[variant === 'portrait' ? 'landscape' : 'portrait']) {
				return;
			}
			yield* setCoverVariants(comicId, Struct.omit(cover, [variant]));
		}),
	);

/** Takes the whole cover away, with its undo step, and deletes their files (REQ-012). */
export const removeCoverFiles = (comicId: string) => runAssetWorkflow(() => removeCover(comicId));

/** Brings the previous cover back and deletes the replaced one's files (REQ-413-3). */
export const restorePreviousCover = (comicId: string) =>
	runAssetWorkflow(() => restoreCover(comicId));

/**
 * Makes the user's own picture the cover (REQ-584-8), described by the comic's title, with
 * the cover it replaces as the one to restore. Nothing is sent to the server.
 */
export const uploadCoverImage = (comicId: string, file: Blob) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const comic = yield* findComic(comicId);
			const { variant, asset } = yield* stageUpload(file, stage);
			yield* setCover(comicId, { alt: comic.title, [variant]: asset });
			return variant;
		}),
	);

/** Keeps the new cover and deletes the previous one's files (#758). */
export const keepNewCover = (comicId: string) => runAssetWorkflow(() => keepCover(comicId));
