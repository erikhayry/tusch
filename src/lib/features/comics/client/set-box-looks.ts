// Choosing the looks of captions and speech bubbles: one domain command, one write
// (docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { SetBoxLooksInputSchema } from '#lib/features/comics/contracts/set-box-looks.ts';
import { ComicRepository, setBoxLooks } from './comic-commands';
import { ComicsTag } from './list-comics';

/** The looks couldn't be kept: the comic is gone, or this browser refused the write. */
export class SetBoxLooksFailure extends Schema.TaggedError<SetBoxLooksFailure>()(
	'SetBoxLooksFailure',
	{},
) {}

export class SetBoxLooks extends Command.Service<SetBoxLooks>()('tusch/comics/SetBoxLooks', {
	args: SetBoxLooksInputSchema,
	error: SetBoxLooksFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library comes from the root, captured once.
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, boxLooks }) =>
				setBoxLooks(comicId, boxLooks).pipe(
					Effect.mapError(() => new SetBoxLooksFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
