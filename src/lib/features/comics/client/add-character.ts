// Adding a character to a comic the user wrote: their name and look as typed, one domain
// command and one write (REQ-494-4).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { Ids } from '#lib/client/ids.ts';
import { CharacterInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { addCharacter } from './character-commands';
import { type ComicRepository } from './comic-repository';
import { ComicsTag } from './list-comics';

/** The character couldn't be kept: the comic is gone, or this browser refused the write. */
export class AddCharacterFailure extends Schema.TaggedError<AddCharacterFailure>()(
	'AddCharacterFailure',
	{},
) {}

export class AddCharacter extends Command.Service<AddCharacter>()('tusch/comics/AddCharacter', {
	args: { comicId: Schema.String, character: CharacterInputSchema },
	success: Schema.String,
	error: AddCharacterFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | Ids>();
			return ({ comicId, character }) =>
				Effect.gen(function* () {
					const id = yield* (yield* Ids).next;
					yield* addCharacter(comicId, { id, ...character, images: [] });
					return id;
				}).pipe(
					Effect.mapError(() => new AddCharacterFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
