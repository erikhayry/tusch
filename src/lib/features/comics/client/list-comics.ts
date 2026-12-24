import { Effect, Schema } from 'effect';
import { Query } from 'effect/ui';
import { ComicSchema } from '#lib/types/comic.ts';
import { ComicRepository } from './comic-repository';
import { ComicStorageError } from './comic-persistence';

/** Every query that reads the comics; a command that changes them invalidates it. */
export const ComicsTag = Query.Tag('comics');

/** The comics in this browser, from the repository the root holds. */
export class ListComics extends Query.Service<ListComics>()('tusch/comics/ListComics', {
	success: Schema.Array(ComicSchema),
	error: ComicStorageError,
	// The repository holds the comics in memory, and a command that changes them
	// invalidates this query, so a result never goes stale on its own.
	staleTime: 'Infinity',
	tags: [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const repository = yield* ComicRepository;
			return () => repository.all;
		}),
	);
}
