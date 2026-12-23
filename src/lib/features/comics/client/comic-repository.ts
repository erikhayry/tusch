// The comics in memory, loaded once, and the one way to change them: each change is one
// copy-on-write update and exactly one persistence write of the snapshot.
import { Clock, Context, Effect, Layer, Option, Ref, Schema, Semaphore } from 'effect';
import type { Comic } from '#lib/types/comic.ts';
import { ComicPersistence, type ComicStorageError } from './comic-persistence';

export class ComicNotFoundError extends Schema.TaggedError<ComicNotFoundError>()(
	'ComicNotFoundError',
	{ comicId: Schema.String },
) {}

export class PanelNotFoundError extends Schema.TaggedError<PanelNotFoundError>()(
	'PanelNotFoundError',
	{ comicId: Schema.String, panelId: Schema.String },
) {}

type Comics = ReadonlyArray<Comic>;

/** The comics in memory, loaded once, and the one way to change them. */
export class ComicRepository extends Context.Service<
	ComicRepository,
	{
		/** The comics, loaded from storage on first use (REQ-026 keeps corrupt data aside). */
		readonly all: Effect.Effect<Comics, ComicStorageError>;
		/**
		 * Runs `next` on the current comics, writes its result once and only then keeps it.
		 * Changes run one at a time, so none reads comics another is about to replace. When
		 * `next` fails, or the write does, the comics stay as they were. `restoring` keeps the
		 * times the comics come with: a comic brought back from a backup was edited when it says.
		 */
		readonly change: <E>(
			next: (comics: Comics) => Effect.Effect<Comics, E>,
			options?: { readonly restoring: boolean },
		) => Effect.Effect<void, E | ComicStorageError>;
	}
>()('tusch/comics/ComicRepository') {
	static readonly layer = Layer.effect(
		ComicRepository,
		Effect.gen(function* () {
			const persistence = yield* ComicPersistence;
			const loaded = yield* Ref.make(Option.none<Comics>());
			const lock = yield* Semaphore.make(1);

			const current = Effect.gen(function* () {
				const held = yield* Ref.get(loaded);
				if (Option.isSome(held)) {
					return held.value;
				}
				const comics = yield* persistence.load;
				yield* Ref.set(loaded, Option.some(comics));
				return comics;
			});

			const change = <E>(
				next: (comics: Comics) => Effect.Effect<Comics, E>,
				options?: { readonly restoring: boolean },
			) =>
				Effect.gen(function* () {
					const before = yield* current;
					const now = yield* Clock.currentTimeMillis;
					// A comic that is new or was changed is marked with the time, here where every
					// change is written, so no command has to (#969). One left as it was keeps its own.
					const comics = (yield* next(before)).map((comic) =>
						options?.restoring || before.includes(comic) ? comic : { ...comic, editedAt: now },
					);
					yield* persistence.save(comics);
					yield* Ref.set(loaded, Option.some(comics));
				}).pipe(lock.withPermit);

			return ComicRepository.of({ all: lock.withPermit(current), change });
		}),
	);
}

/** Runs `change` on one comic, or fails when the library has no comic with that id. */
export function changeComic<E>(comicId: string, change: (comic: Comic) => Effect.Effect<Comic, E>) {
	return Effect.gen(function* () {
		const repository = yield* ComicRepository;
		yield* repository.change((comics) =>
			Effect.gen(function* () {
				const comic = comics.find(({ id }) => id === comicId);
				if (!comic) {
					return yield* new ComicNotFoundError({ comicId });
				}
				const next = yield* change(comic);
				return comics.map((existing) => (existing.id === comicId ? next : existing));
			}),
		);
	});
}
