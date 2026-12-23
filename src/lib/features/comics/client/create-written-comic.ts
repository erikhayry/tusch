// Making a comic the user writes themselves: no AI and no key, one domain command and one
// write (REQ-494-2, docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { Ids } from '#lib/client/ids.ts';
import { WrittenComicInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { addComic } from './comic-commands';
import { type ComicRepository } from './comic-repository';
import { comicNamed } from './comic-named';
import { episodeCharacters, groupKeyOf } from './series';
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
		args: {
			input: WrittenComicInputSchema,
			/** The comic this one is the next episode of, whose characters it keeps (REQ-581). */
			episodeOf: Schema.optionalKey(Schema.String),
		},
		success: Schema.String,
		error: CreateWrittenComicFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and the id maker come from the root, captured once.
			const services = yield* Effect.context<ComicRepository | Ids>();
			return ({ input, episodeOf }) =>
				Effect.gen(function* () {
					const id = yield* (yield* Ids).next;
					const earlier = episodeOf === undefined ? undefined : yield* comicNamed(episodeOf);
					yield* addComic({
						id,
						title: input.title,
						style: input.style,
						...(input.style === 'custom' &&
							input.customStyle !== undefined && { customStyle: input.customStyle }),
						imageFormat: input.imageFormat,
						written: true,
						panels: [],
						// The earlier comic's cast, with their names and looks but none of its images.
						characters: earlier
							? episodeCharacters(earlier).map((character) => ({ ...character, images: [] }))
							: [],
						...(earlier && { groupId: groupKeyOf(earlier) }),
					});
					return id;
				}).pipe(
					Effect.mapError(() => new CreateWrittenComicFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
