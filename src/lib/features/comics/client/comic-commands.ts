// The domain commands: each makes one copy-on-write change to the comics and exactly
// one persistence write of the snapshot (docs/rules/forms.md, "Domain command"). A
// later feature adds its command here, built on `ComicRepository.change`.
import { Context, Effect, Layer, Option, Ref, Schema, Semaphore } from 'effect';
import type { Comic, Panel } from '#lib/types/comic.ts';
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
		 * `next` fails, or the write does, the comics stay as they were.
		 */
		readonly change: <E>(
			next: (comics: Comics) => Effect.Effect<Comics, E>,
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

			const change = <E>(next: (comics: Comics) => Effect.Effect<Comics, E>) =>
				Effect.gen(function* () {
					const comics = yield* next(yield* current);
					yield* persistence.save(comics);
					yield* Ref.set(loaded, Option.some(comics));
				}).pipe(lock.withPermit);

			return ComicRepository.of({ all: lock.withPermit(current), change });
		}),
	);
}

/** Runs `change` on one comic, or fails when the library has no comic with that id. */
function changeComic<E>(comicId: string, change: (comic: Comic) => Effect.Effect<Comic, E>) {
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

/** Adds a comic to the library, or replaces the one with its id. */
export const addComic = Effect.fn('addComic')(function* (comic: Comic) {
	const repository = yield* ComicRepository;
	yield* repository.change((comics) =>
		Effect.succeed(
			comics.some(({ id }) => id === comic.id)
				? comics.map((existing) => (existing.id === comic.id ? comic : existing))
				: [...comics, comic],
		),
	);
});

export const deleteComic = Effect.fn('deleteComic')(function* (comicId: string) {
	const repository = yield* ComicRepository;
	yield* repository.change((comics) =>
		comics.some(({ id }) => id === comicId)
			? Effect.succeed(comics.filter(({ id }) => id !== comicId))
			: Effect.fail(new ComicNotFoundError({ comicId })),
	);
});

export const renameComic = Effect.fn('renameComic')(function* (comicId: string, title: string) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, title }));
});

/** Runs `change` on one panel of a comic: the base of every panel command. */
export const changePanel = Effect.fn('changePanel')(function* <E>(
	comicId: string,
	panelId: string,
	change: (panel: Panel) => Effect.Effect<Panel, E>,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const next = yield* change(panel);
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
			};
		}),
	);
});
