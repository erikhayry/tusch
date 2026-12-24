// Undo and Redo: one domain command, one write (docs/rules/forms.md, #808).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { RestoreTextInputSchema } from '#lib/features/comics/contracts/restore-text.ts';
import { ComicRepository } from './comic-repository';
import { restoreText } from './comic-commands';
import { ComicsTag } from './list-comics';

/** The step couldn't be taken: its panel is gone, or this browser refused the write. */
export class RestoreTextFailure extends Schema.TaggedError<RestoreTextFailure>()(
	'RestoreTextFailure',
	{},
) {}

export class RestoreText extends Command.Service<RestoreText>()('tusch/comics/RestoreText', {
	args: RestoreTextInputSchema,
	error: RestoreTextFailure,
	invalidates: () => [ComicsTag],
	// One step at a time, in the order they were pressed.
	mode: 'queue',
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, state }) =>
				restoreText(comicId, state).pipe(
					Effect.mapError(() => new RestoreTextFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
