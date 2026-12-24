// One comic from the library, read as it is stored now.
import { Effect } from 'effect';
import { ComicNotFoundError, ComicRepository } from './comic-repository';

export const comicNamed = Effect.fn('comicNamed')(function* (comicId: string) {
	const comics = yield* (yield* ComicRepository).all;
	const comic = comics.find(({ id }) => id === comicId);
	return comic ?? (yield* new ComicNotFoundError({ comicId }));
});
