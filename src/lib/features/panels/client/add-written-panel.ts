// Adding a panel the user writes, in a written comic: no AI, one domain command and one write
// (REQ-524-2).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { Ids } from '#lib/client/ids.ts';
import { type ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { insertPanel } from '#lib/features/comics/client/panel-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { PanelTextSchema } from '../contracts/panel-text';

/** The panel couldn't be kept: the comic is gone, or this browser refused the write. */
export class AddWrittenPanelFailure extends Schema.TaggedError<AddWrittenPanelFailure>()(
	'AddWrittenPanelFailure',
	{},
) {}

/** Adds a panel with only its scene at `index`, and answers with its id. */
export class AddWrittenPanel extends Command.Service<AddWrittenPanel>()(
	'tusch/panels/AddWrittenPanel',
	{
		args: {
			comicId: Schema.String,
			index: Schema.Int,
			scene: PanelTextSchema,
			/** The empty slot it was asked for, on page mode's canvas. */
			place: Schema.optional(PanelPlaceSchema),
		},
		success: Schema.String,
		error: AddWrittenPanelFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | Ids>();
			return ({ comicId, index, scene, place }) =>
				Effect.gen(function* () {
					const id = yield* (yield* Ids).next;
					// A written panel has no time, place or season: the user writes none (REQ-524-2).
					yield* insertPanel(
						comicId,
						{ id, editorialTitle: '', visualDescription: scene, captions: [], dialogue: [] },
						index,
						place,
					);
					return id;
				}).pipe(
					Effect.mapError(() => new AddWrittenPanelFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
