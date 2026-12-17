// Bringing a panel's previous image back, one step (REQ-048): local only, no request.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { restorePreviousImage } from './workflows/save-panel-image';

/** Nothing was kept to restore, the comic is gone, or this browser refused the write. */
export class RestorePanelImageFailure extends Schema.TaggedError<RestorePanelImageFailure>()(
	'RestorePanelImageFailure',
	{},
) {}

export class RestorePanelImage extends Command.Service<RestorePanelImage>()(
	'tusch/panels/RestorePanelImage',
	{
		args: { comicId: Schema.String, panelId: Schema.String },
		error: RestorePanelImageFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<AssetStore | ComicRepository>();
			return ({ comicId, panelId }) =>
				restorePreviousImage(comicId, panelId).pipe(
					Effect.mapError(() => new RestorePanelImageFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
