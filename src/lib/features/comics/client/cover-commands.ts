// The domain commands on a comic's cover.
import { Effect, Schema, Struct } from 'effect';
import type { ResponsivePanelImage } from '#lib/types/comic.ts';
import { changeComic } from './comic-repository';

/** The comic has no cover kept to restore. */
export class NoPreviousCoverError extends Schema.TaggedError<NoPreviousCoverError>()(
	'NoPreviousCoverError',
	{ comicId: Schema.String },
) {}

/**
 * Gives the comic a new cover, in one write (REQ-413-1). The cover it replaces becomes the
 * one step of undo; the one before goes (REQ-413-5).
 */
export const setCover = Effect.fn('setCover')(function* (
	comicId: string,
	cover: ResponsivePanelImage,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.succeed({
			...Struct.omit(comic, ['previousCover']),
			cover,
			...(comic.cover && { previousCover: comic.cover }),
		}),
	);
});

/**
 * Gives the cover a variant it lacked, or takes one of two away (REQ-280-1), in one write.
 * Nothing becomes a step of undo: the other variant stays as it was.
 */
export const setCoverVariants = Effect.fn('setCoverVariants')(function* (
	comicId: string,
	cover: ResponsivePanelImage,
) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, cover }));
});

/** Takes the cover away with the one kept to restore: nothing is left to undo (REQ-413-7). */
export const removeCover = Effect.fn('removeCover')(function* (comicId: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.succeed(Struct.omit(comic, ['cover', 'previousCover'])),
	);
});

/** Brings the previous cover back; the one it replaces goes, with no redo (REQ-413-3). */
export const restoreCover = Effect.fn('restoreCover')(function* (comicId: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!comic.previousCover) {
				return yield* new NoPreviousCoverError({ comicId });
			}
			return { ...Struct.omit(comic, ['previousCover']), cover: comic.previousCover };
		}),
	);
});

/** Keeps a kids comic's new cover and lets the previous one go, in one write (#758). */
export const keepCover = Effect.fn('keepCover')(function* (comicId: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!comic.previousCover) {
				return yield* new NoPreviousCoverError({ comicId });
			}
			return Struct.omit(comic, ['previousCover']);
		}),
	);
});
