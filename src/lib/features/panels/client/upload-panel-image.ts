// Using one's own picture as a panel's image or the cover (REQ-584): local only, no request.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { COVER_ID, ImageVariantSchema } from '#lib/types/comic.ts';
import { uploadCoverImage } from './workflows/save-cover-image';
import { uploadPanelImage } from './workflows/upload-panel-image';

/** Why an upload didn't become the panel's image. */
export const UploadFailureReasonSchema = Schema.Literals(['unreadable', 'storage']);
export type UploadFailureReason = typeof UploadFailureReasonSchema.Type;

/** The file isn't a picture the browser can read, or this browser refused the write. */
export class UploadPanelImageFailure extends Schema.TaggedError<UploadPanelImageFailure>()(
	'UploadPanelImageFailure',
	{ reason: UploadFailureReasonSchema },
) {}

export class UploadPanelImage extends Command.Service<UploadPanelImage>()(
	'tusch/panels/UploadPanelImage',
	{
		/** `panelId` is the panel's id, or `COVER_ID` for the cover. */
		args: { comicId: Schema.String, panelId: Schema.String, file: Schema.instanceOf(File) },
		/** The shape the picture has, so the stage can show it (REQ-584-1). */
		success: ImageVariantSchema,
		error: UploadPanelImageFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and its files come from the root, captured once.
			const services = yield* Effect.context<AssetStore | ComicRepository | ImageCrop | Ids>();
			return ({ comicId, panelId, file }) =>
				(panelId === COVER_ID
					? uploadCoverImage(comicId, file)
					: uploadPanelImage(comicId, panelId, file)
				).pipe(
					Effect.mapError(
						(error) =>
							new UploadPanelImageFailure({
								reason: error._tag === 'CropError' ? 'unreadable' : 'storage',
							}),
					),
					Effect.provideContext(services),
				);
		}),
	);
}
