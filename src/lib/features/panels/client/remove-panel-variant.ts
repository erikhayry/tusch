// Removing one variant of a panel's image from the stage (REQ-279-2): local only, no request.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { ImageVariantSchema } from '#lib/types/comic.ts';
import { removePanelVariant } from './workflows/save-panel-image';

/** The variant couldn't be removed: the comic is gone, or this browser refused the write. */
export class RemovePanelVariantFailure extends Schema.TaggedError<RemovePanelVariantFailure>()(
	'RemovePanelVariantFailure',
	{},
) {}

export class RemovePanelVariant extends Command.Service<RemovePanelVariant>()(
	'tusch/panels/RemovePanelVariant',
	{
		args: { comicId: Schema.String, panelId: Schema.String, variant: ImageVariantSchema },
		error: RemovePanelVariantFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and its files come from the root, captured once.
			const services = yield* Effect.context<AssetStore | ComicRepository | ImageCrop | Ids>();
			return ({ comicId, panelId, variant }) =>
				removePanelVariant(comicId, panelId, variant).pipe(
					Effect.mapError(() => new RemovePanelVariantFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
