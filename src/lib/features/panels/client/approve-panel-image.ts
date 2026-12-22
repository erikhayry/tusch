// "Approve" on the check of a panel's image (#881): the comic remembers which picture the
// user approved. Local only.
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import {
	approvePanelImage,
	type ComicRepository,
} from '#lib/features/comics/client/comic-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';

/** The panel or its image is gone, or this browser refused the write. */
export class ApprovePanelImageFailure extends Schema.TaggedError<ApprovePanelImageFailure>()(
	'ApprovePanelImageFailure',
	{},
) {}

export class ApprovePanelImage extends Command.Service<ApprovePanelImage>()(
	'tusch/panels/ApprovePanelImage',
	{
		args: { comicId: Schema.String, panelId: Schema.String },
		error: ApprovePanelImageFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, panelId }) =>
				approvePanelImage(comicId, panelId).pipe(
					Effect.mapError(() => new ApprovePanelImageFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
