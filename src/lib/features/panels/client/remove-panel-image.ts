// Removing a panel's image (REQ-017), or one variant of it (REQ-279-2): local only, no request.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { ImageVariantSchema } from '#lib/types/comic.ts';
import { removePanelImageFiles, removePanelVariant } from './workflows/save-panel-image';

/** The image couldn't be removed: the comic is gone, or this browser refused the write. */
export class RemovePanelImageFailure extends Schema.TaggedError<RemovePanelImageFailure>()(
	'RemovePanelImageFailure',
	{},
) {}

export class RemovePanelImage extends Command.Service<RemovePanelImage>()(
	'tusch/panels/RemovePanelImage',
	{
		args: {
			comicId: Schema.String,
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
				(variant === null
					? removePanelImageFiles(comicId, panelId)
					: removePanelVariant(comicId, panelId, variant)
				).pipe(
					Effect.mapError(() => new RemovePanelImageFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
