// Changing a comic's image format: one domain command, one write (docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { SetImageFormatInputSchema } from '#lib/features/comics/contracts/set-image-format.ts';
import { ComicRepository } from './comic-repository';
import { setImageFormat } from './comic-commands';
import { ComicsTag } from './list-comics';

/** The format couldn't be kept: the comic is gone, or this browser refused the write. */
export class SetImageFormatFailure extends Schema.TaggedError<SetImageFormatFailure>()(
	'SetImageFormatFailure',
	{},
) {}

export class SetImageFormat extends Command.Service<SetImageFormat>()(
	'tusch/comics/SetImageFormat',
	{
		args: SetImageFormatInputSchema,
		error: SetImageFormatFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library comes from the root, captured once.
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, imageFormat }) =>
				setImageFormat(comicId, imageFormat).pipe(
					Effect.mapError(() => new SetImageFormatFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
