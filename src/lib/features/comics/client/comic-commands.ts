// The domain commands on a whole comic. Every domain command makes one copy-on-write change to
// the comics and exactly one persistence write of the snapshot (docs/rules/forms.md, "Domain
// command"). A later feature adds its command here, or in the file beside this one for what it
// changes, built on `ComicRepository.change`.
import { Effect, Struct } from 'effect';
import type { Comic, ComicPage, BoxLooks, ImageFormat } from '#lib/types/comic.ts';
import type { TextState } from '#lib/features/comics/contracts/restore-text.ts';
import { ComicNotFoundError, ComicRepository, changeComic } from './comic-repository';
import { changePages } from './page-commands';
import { changePanel } from './panel-commands';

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

/** Brings a comic back from a backup as it was, its own time and all (#290). */
export const restoreComic = Effect.fn('restoreComic')(function* (comic: Comic) {
	const repository = yield* ComicRepository;
	yield* repository.change((comics) => Effect.succeed([...comics, comic]), { restoring: true });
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

/** Keeps who made the comic (#1030); an empty name takes the key away. */
export const setWriter = Effect.fn('setWriter')(function* (comicId: string, writer: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.succeed(writer === '' ? Struct.omit(comic, ['writer']) : { ...comic, writer }),
	);
});

/** Changes the variants a comic's images are made in from now on (REQ-103-1). */
export const setImageFormat = Effect.fn('setImageFormat')(function* (
	comicId: string,
	imageFormat: ImageFormat,
) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, imageFormat }));
});

/** Keeps the looks the user chose for captions and speech bubbles (REQ-498-4). */
export const setBoxLooks = Effect.fn('setBoxLooks')(function* (
	comicId: string,
	boxLooks: BoxLooks,
) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, boxLooks }));
});

/** Sorts ids by their text, the same way on every browser. */
const byText = (a: string, b: string) => a.localeCompare(b);

/** Both hold the same panels, wherever they are. */
const samePanelsOn = (a: ReadonlyArray<ComicPage>, b: ReadonlyArray<ComicPage>) => {
	const ids = (pages: ReadonlyArray<ComicPage>) =>
		pages
			.flatMap(({ slots, side }) => [...slots, ...side])
			.filter((id) => id !== null)
			.toSorted(byText);
	const [x, y] = [ids(a), ids(b)];
	return x.length === y.length && x.every((id, at) => id === y[at]);
};

/**
 * Puts a panel's text, or the comic's title, back as a step of Undo or Redo had it, in one
 * write (#808). A panel that is gone fails, so its step is dropped.
 */
export const restoreText = Effect.fn('restoreText')(function* (comicId: string, state: TextState) {
	switch (state._tag) {
		case 'Title':
			return yield* renameComic(comicId, state.title);
		case 'Writer':
			return yield* setWriter(comicId, state.writer);
		// The panels as they were placed: a panel added or deleted since makes the step fail.
		case 'Pages':
			return yield* changePages(comicId, (pages) =>
				samePanelsOn(pages, state.pages) ? state.pages : undefined,
			);
		// `null` was never chosen: the key goes, as before the first choice.
		case 'Looks':
			return yield* changeComic(comicId, (comic) =>
				Effect.succeed(
					state.boxLooks === null
						? Struct.omit(comic, ['boxLooks'])
						: { ...comic, boxLooks: state.boxLooks },
				),
			);
		case 'ImageFormat':
			return yield* changeComic(comicId, (comic) =>
				Effect.succeed(
					state.imageFormat === null
						? Struct.omit(comic, ['imageFormat'])
						: { ...comic, imageFormat: state.imageFormat },
				),
			);
	}
	const { captions, dialogue, visualDescription } = state;
	yield* changePanel(comicId, state.panelId, (panel) =>
		Effect.succeed({ ...panel, captions, dialogue, visualDescription }),
	);
});
