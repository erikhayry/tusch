// Deleting a comic from the Library: one domain command inside the asset workflow, which
// deletes the image files no comic refers to any more (REQ-002, REQ-025).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import { type ComicRepository } from './comic-repository';
import { deleteComic } from './comic-commands';
import { ComicsTag } from './list-comics';
import { runAssetWorkflow } from './workflows/asset-workflow';

/** The comic couldn't be deleted: it is gone already, or this browser refused the write. */
export class DeleteComicFailure extends Schema.TaggedError<DeleteComicFailure>()(
	'DeleteComicFailure',
	{},
) {}

export class DeleteComic extends Command.Service<DeleteComic>()('tusch/comics/DeleteComic', {
	args: { comicId: Schema.String },
	error: DeleteComicFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and its files come from the root, captured once.
			const services = yield* Effect.context<AssetStore | ComicRepository>();
			return ({ comicId }) =>
				runAssetWorkflow(() => deleteComic(comicId)).pipe(
					Effect.mapError(() => new DeleteComicFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
