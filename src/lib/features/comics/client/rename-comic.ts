// Renaming a comic: one domain command, one write (docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { RenameComicInputSchema } from '#lib/features/comics/contracts/rename-comic.ts';
import { ComicRepository } from './comic-repository';
import { renameComic } from './comic-commands';
import { ComicsTag } from './list-comics';

/** The title couldn't be kept: the comic is gone, or this browser refused the write. */
export class RenameComicFailure extends Schema.TaggedError<RenameComicFailure>()(
	'RenameComicFailure',
	{},
) {}

export class RenameComic extends Command.Service<RenameComic>()('tusch/comics/RenameComic', {
	args: RenameComicInputSchema,
	error: RenameComicFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library comes from the root, captured once.
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, title }) =>
				renameComic(comicId, title).pipe(
					Effect.mapError(() => new RenameComicFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
