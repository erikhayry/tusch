// A comic too long for one request, written part by part (#1074): what runs next, and going on
// from the part that failed.
import { Struct } from 'effect';
import { Command } from 'effect/ui';
import {
	isLongComic,
	KeepLongComic,
	partOf,
	WriteComicPart,
} from '#lib/features/comics/client/write-long-comic.ts';
import type { CreateComicInput } from '#lib/features/comics/contracts/create-comic.ts';
import type { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import type { Comic } from '#lib/types/comic.ts';
import { ComposerDef, type ComposerModel } from './model';
import { ComposerMessage } from './messages';

type Long = NonNullable<ComposerModel['long']>;
/** The composer's props: the earlier comic a new episode is written after, if any. */
type Episode = { readonly episodeOf: Comic | null };

/** The long comic a request starts, or none when one request writes it. */
export const longFor = (input: CreateComicInput, { episodeOf }: Episode): Long | null =>
	isLongComic(input) ? { input, episodeOf: episodeOf?.id ?? null, written: null, part: 0 } : null;

/**
 * Whether "Try again" goes on with the comic that failed: the form still asks for the same one,
 * after the same earlier comic.
 * What was changed since is a new comic, written from its start.
 */
export const goesOn = (
	long: Long | null,
	asked: CreateComicInput,
	{ episodeOf }: Episode,
): long is Long =>
	long !== null &&
	long.episodeOf === (episodeOf?.id ?? null) &&
	JSON.stringify(Struct.omit(long.input, ['answers', 'outline'])) === JSON.stringify(asked);

const onFailure = ({ reason, details }: GenerationFailure) =>
	ComposerMessage.FailedCreate({ reason, details });

/** The next step of a long comic: its next part, or keeping it once it is whole. */
export const continueLong = ({ input, episodeOf, written, part }: Long) => {
	const episode = episodeOf === null ? {} : { episodeOf };
	return written !== null && partOf(input, part) === null
		? KeepLongComic.make({ comic: written, ...episode }).pipe(
				Command.match({
					onSuccess: (comicId) => ComposerMessage.SucceededCreate({ comicId, check: true }),
					onFailure,
				}),
				// The library has the comic before its address opens, so it is found.
				Command.afterRefetch('10 seconds'),
			)
		: WriteComicPart.make({ input, written, part, ...episode }).pipe(
				Command.match({
					onSuccess: (comic) => ComposerMessage.WroteComicPart({ comic }),
					onFailure,
				}),
			);
};

export const longComicUpdates = {
	WroteComicPart: ComposerDef.update('WroteComicPart', ($, { comic }) => {
		const { long } = $.model;
		if (long === null || !$.model.running) {
			return $.model;
		}
		const next = { ...long, written: comic, part: long.part + 1 };
		return $.evolve({ long: next }).run(continueLong(next));
	}),
};
