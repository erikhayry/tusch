// One edit to a panel's captions or dialogue from the inspector (REQ-019, REQ-020).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { changePanelText } from '#lib/features/comics/client/panel-commands.ts';
import { type ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { PanelTextChangeSchema } from '../contracts/panel-text';

/** The edit wasn't kept: the comic or its text is gone, or this browser refused the write. */
export class ChangePanelTextFailure extends Schema.TaggedError<ChangePanelTextFailure>()(
	'ChangePanelTextFailure',
	{},
) {}

export class ChangePanelText extends Command.Service<ChangePanelText>()(
	'tusch/panels/ChangePanelText',
	{
		args: { comicId: Schema.String, panelId: Schema.String, change: PanelTextChangeSchema },
		error: ChangePanelTextFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, panelId, change }) =>
				changePanelText(comicId, panelId, change).pipe(
					Effect.mapError(() => new ChangePanelTextFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
