// "Approve" on the check of a panel's image (#881), or "Approve all" for every portrait that
// waits (#882): the comic remembers which picture the user approved. Local only.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { approvePanelImages } from '#lib/features/comics/client/panel-image-commands.ts';
import { type ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';

/** The panel or its image is gone, or this browser refused the write. */
export class ApprovePanelImageFailure extends Schema.TaggedError<ApprovePanelImageFailure>()(
	'ApprovePanelImageFailure',
	{},
) {}

export class ApprovePanelImage extends Command.Service<ApprovePanelImage>()(
	'tusch/panels/ApprovePanelImage',
	{
		args: { comicId: Schema.String, panelIds: Schema.Array(Schema.String) },
		error: ApprovePanelImageFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, panelIds }) =>
				approvePanelImages(comicId, panelIds).pipe(
					Effect.mapError(() => new ApprovePanelImageFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
