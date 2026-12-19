// Keeping a kids panel's redrawn picture and letting the last one go (#757): local only.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { keepNewImage } from './workflows/save-panel-image';

/** Nothing was kept to let go, the comic is gone, or this browser refused the write. */
export class KeepPanelImageFailure extends Schema.TaggedError<KeepPanelImageFailure>()(
	'KeepPanelImageFailure',
	{},
) {}

export class KeepPanelImage extends Command.Service<KeepPanelImage>()(
	'tusch/panels/KeepPanelImage',
	{
		args: { comicId: Schema.String, panelId: Schema.String },
		error: KeepPanelImageFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<AssetStore | ComicRepository>();
			return ({ comicId, panelId }) =>
				keepNewImage(comicId, panelId).pipe(
					Effect.mapError(() => new KeepPanelImageFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
