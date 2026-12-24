// Changing a character's look on the Cast tab: one domain command and one write (#697).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { LookChangeSchema } from '#lib/features/comics/contracts/character-look.ts';
import { changeCharacterLook } from './character-commands';
import { type ComicRepository } from './comic-repository';
import { ComicsTag } from './list-comics';

/** The look couldn't be kept: the character is gone, or this browser refused the write. */
export class ChangeCharacterLookFailure extends Schema.TaggedError<ChangeCharacterLookFailure>()(
	'ChangeCharacterLookFailure',
	{},
) {}

export class ChangeCharacterLook extends Command.Service<ChangeCharacterLook>()(
	'tusch/comics/ChangeCharacterLook',
	{
		args: { comicId: Schema.String, characterId: Schema.String, change: LookChangeSchema },
		success: Schema.Void,
		error: ChangeCharacterLookFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, characterId, change }) =>
				changeCharacterLook(comicId, characterId, change).pipe(
					Effect.mapError(() => new ChangeCharacterLookFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
