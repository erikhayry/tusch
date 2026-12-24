// Deleting a panel from the inspector (REQ-013, REQ-323-5): local only, no request.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { deletePanelFiles } from './workflows/delete-panel';

/** The panel wasn't deleted: the comic or panel is gone, or this browser refused the write. */
export class DeletePanelFailure extends Schema.TaggedError<DeletePanelFailure>()(
	'DeletePanelFailure',
	{},
) {}

export class DeletePanel extends Command.Service<DeletePanel>()('tusch/panels/DeletePanel', {
	args: { comicId: Schema.String, panelId: Schema.String },
	error: DeletePanelFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and its files come from the root, captured once.
			const services = yield* Effect.context<AssetStore | ComicRepository | ImageCrop | Ids>();
			return ({ comicId, panelId }) =>
				deletePanelFiles(comicId, panelId).pipe(
					Effect.mapError(() => new DeletePanelFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
