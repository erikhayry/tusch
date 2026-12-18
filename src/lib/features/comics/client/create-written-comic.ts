// Making a comic the user writes themselves: no AI and no key, one domain command and one
// write (REQ-494-2, docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { Ids } from '#lib/client/ids.ts';
import { WrittenComicInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { addComic, type ComicRepository } from './comic-commands';
import { ComicsTag } from './list-comics';

/** The comic couldn't be kept: this browser refused the write. */
export class CreateWrittenComicFailure extends Schema.TaggedError<CreateWrittenComicFailure>()(
	'CreateWrittenComicFailure',
	{},
) {}

/** Makes an empty written comic and answers with its id, once the library has it. */
export class CreateWrittenComic extends Command.Service<CreateWrittenComic>()(
	'tusch/comics/CreateWrittenComic',
	{
		args: { input: WrittenComicInputSchema },
		success: Schema.String,
		error: CreateWrittenComicFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and the id maker come from the root, captured once.
			const services = yield* Effect.context<ComicRepository | Ids>();
			return ({ input }) =>
				Effect.gen(function* () {
					const id = yield* (yield* Ids).next;
					yield* addComic({
						id,
						title: input.title,
						style: input.style,
						imageFormat: input.imageFormat,
						written: true,
						panels: [],
						characters: [],
					});
					return id;
				}).pipe(
					Effect.mapError(() => new CreateWrittenComicFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
