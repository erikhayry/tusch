// Removing a panel's image (REQ-017) or the cover (REQ-012), or one variant of either
// (REQ-279-2, REQ-280-1): local only, no request.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { COVER_ID, type ImageVariant, ImageVariantSchema } from '#lib/types/comic.ts';
import { removeCoverFiles, removeCoverVariant } from './workflows/save-cover-image';
import { removePanelImageFiles, removePanelVariant } from './workflows/save-panel-image';

/** The image couldn't be removed: the comic is gone, or this browser refused the write. */
export class RemovePanelImageFailure extends Schema.TaggedError<RemovePanelImageFailure>()(
	'RemovePanelImageFailure',
	{},
) {}

/** The cover's or a panel's image, whole or one variant of it. */
const removal = (comicId: string, panelId: string, variant: ImageVariant | null) => {
	if (panelId === COVER_ID) {
		return variant === null ? removeCoverFiles(comicId) : removeCoverVariant(comicId, variant);
	}
	return variant === null
		? removePanelImageFiles(comicId, panelId)
		: removePanelVariant(comicId, panelId, variant);
};

export class RemovePanelImage extends Command.Service<RemovePanelImage>()(
	'tusch/panels/RemovePanelImage',
	{
		args: {
			comicId: Schema.String,
			/** The panel's id, or `COVER_ID` for the cover. */
			panelId: Schema.String,
			/** The one variant to remove; `null` removes the whole image. */
			variant: Schema.NullOr(ImageVariantSchema),
		},
		error: RemovePanelImageFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and its files come from the root, captured once.
			const services = yield* Effect.context<AssetStore | ComicRepository | ImageCrop | Ids>();
			return ({ comicId, panelId, variant }) =>
				removal(comicId, panelId, variant).pipe(
					Effect.mapError(() => new RemovePanelImageFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
