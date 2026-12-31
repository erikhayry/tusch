// A comic too long for one request (#1074): the browser asks for it part by part, each a request
// of its own, and keeps it in the library only once it is whole. The composer holds what is
// written between the parts, so "Try again" goes on from the one that failed.
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { Ids } from '#lib/client/ids.ts';
import { notifyIfHidden } from '#lib/client/notifications.ts';
import {
	type CreateComicInput,
	CreateComicInputSchema,
} from '#lib/features/comics/contracts/create-comic.ts';
import {
	type MorePanelsInput,
	type MorePanelsResult,
	PART_PANELS,
	partRange,
	totalPanels,
} from '#lib/features/comics/contracts/more-panels.ts';
import { pagesFromOutline } from '#lib/features/comics/contracts/story-outline.ts';
import { comicsApi } from '#lib/features/panels/client/panel-image-request.ts';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, ComicSchema } from '#lib/types/comic.ts';
import type { ComicRepository } from './comic-repository';
import { comicRequest } from './comic-request';
import { GenerationFailure, toGenerationFailure } from './generation-failure';
import { comicNamed } from './comic-named';
import { ComicsTag } from './list-comics';
import { episodeCharacters, episodePanels, groupKeyOf } from './series';
import { saveNewComic } from './workflows/save-new-comic';

/**
 * Whether a comic is written in parts. A quick strip and a count the AI picks are always one
 * request; a new episode is written in parts like any other comic (#1129).
 */
export const isLongComic = (input: CreateComicInput) =>
	input.layout !== 'strip' && (totalPanels(input) ?? 0) > PART_PANELS;

/** The panels a part of this comic writes; none when it is whole. */
export const partOf = (input: CreateComicInput, part: number) =>
	partRange(totalPanels(input) ?? 0, part);

/** The requests a part is written with, as the API client has them. */
interface PartsApi<E, R> {
	readonly create: (request: {
		readonly payload: CreateComicInput;
	}) => Effect.Effect<{ readonly comic: Comic }, E, R>;
	readonly morePanels: (request: {
		readonly payload: MorePanelsInput;
	}) => Effect.Effect<MorePanelsResult, E, R>;
}

/** Writes one part and gives the comic with it; the last one gives it the outline's pages. */
export const writePart = Effect.fn('writePart')(function* <E, R>(
	api: PartsApi<E, R>,
	request: CreateComicInput,
	written: Comic | null,
	part: number,
) {
	if (written === null) {
		const { comic } = yield* api.create({ payload: { ...request, inParts: true } });
		return comic;
	}
	const added = yield* api.morePanels({
		payload: {
			request,
			part,
			title: written.title,
			characters: episodeCharacters(written),
			panels: episodePanels(written),
		},
	});
	const panels = [...written.panels, ...added.panels];
	const comic: Comic = {
		...written,
		characters: [...written.characters, ...added.characters],
		panels,
	};
	return request.outline !== undefined && partOf(request, part + 1) === null
		? {
				...comic,
				pages: pagesFromOutline(
					request.outline,
					panels.map(({ id }) => id),
				),
			}
		: comic;
});

/** Writes the next part of a long comic; answers with the comic so far, which it doesn't keep. */
export class WriteComicPart extends Command.Service<WriteComicPart>()(
	'tusch/comics/WriteComicPart',
	{
		args: {
			input: CreateComicInputSchema,
			/** The parts before this one; none for the first. */
			written: Schema.NullOr(ComicSchema),
			part: Schema.Number,
			/** The comic this one is the next episode of, whose characters and panels it keeps (#1129). */
			episodeOf: Schema.optionalKey(Schema.String),
		},
		success: ComicSchema,
		error: GenerationFailure,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | KeyValueStore.KeyValueStore>();
			const api = yield* comicsApi;
			return ({ input, written, part, episodeOf }) =>
				Effect.gen(function* () {
					const { payload } = yield* comicRequest(input, episodeOf);
					return yield* writePart(api, payload, written, part);
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}

/** Keeps a long comic once every part is written; answers with its id. */
export class KeepLongComic extends Command.Service<KeepLongComic>()('tusch/comics/KeepLongComic', {
	args: {
		comic: ComicSchema,
		/** The comic this one is the next episode of: it joins that comic's series (#1129). */
		episodeOf: Schema.optionalKey(Schema.String),
	},
	success: Schema.String,
	error: GenerationFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<
				AssetStore | ComicRepository | Ids | KeyValueStore.KeyValueStore
			>();
			return ({ comic, episodeOf }) =>
				Effect.gen(function* () {
					// The next episode joins the earlier comic's series, as Create comic does it.
					const earlier = episodeOf === undefined ? undefined : yield* comicNamed(episodeOf);
					const kept = earlier ? { ...comic, groupId: groupKeyOf(earlier) } : comic;
					yield* saveNewComic(kept);
					// Saved first, so the notification never names a comic the library lacks.
					yield* notifyIfHidden(m.notifyComicReady(), kept.title);
					return kept.id;
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}
