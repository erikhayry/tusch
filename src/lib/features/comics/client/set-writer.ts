// Setting who made a comic: one domain command, one write (docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { SetWriterInputSchema } from '#lib/features/comics/contracts/set-writer.ts';
import { ComicRepository } from './comic-repository';
import { setWriter } from './comic-commands';
import { ComicsTag } from './list-comics';

/** The writer couldn't be kept: the comic is gone, or this browser refused the write. */
export class SetWriterFailure extends Schema.TaggedError<SetWriterFailure>()(
	'SetWriterFailure',
	{},
) {}

export class SetWriter extends Command.Service<SetWriter>()('tusch/comics/SetWriter', {
	args: SetWriterInputSchema,
	error: SetWriterFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library comes from the root, captured once.
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, writer }) =>
				setWriter(comicId, writer).pipe(
					Effect.mapError(() => new SetWriterFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
