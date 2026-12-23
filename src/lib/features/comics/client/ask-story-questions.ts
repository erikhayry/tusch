// What the AI is asked about a story before it writes the comic: its questions (#884) and
// its outline (#885) (docs/canvas-editor/ai-loop/design.md, "A new comic").
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import {
	type CreateComicInput,
	CreateComicInputSchema,
} from '#lib/features/comics/contracts/create-comic.ts';
import {
	type StoryOutlineResult,
	StoryOutlineResultSchema,
} from '#lib/features/comics/contracts/story-outline.ts';
import {
	type StoryQuestionsResult,
	StoryQuestionsResultSchema,
} from '#lib/features/comics/contracts/story-questions.ts';
import { comicsApi } from '#lib/features/panels/client/panel-image-request.ts';
import { readAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import type { ComicRepository } from './comic-repository';
import { comicRequest } from './comic-request';

const NOTHING_TO_ASK: StoryQuestionsResult = { found: '', questions: [] };
const NO_OUTLINE: StoryOutlineResult = { pages: [] };

const ARGS = {
	input: CreateComicInputSchema,
	/** The comic this one is the next episode of, as `CreateComic` takes it. */
	episodeOf: Schema.optionalKey(Schema.String),
};

/**
 * One request about the comic that is about to be made. It never fails: with "Ask before
 * drawing" off nothing is sent, and a request that can't be sent or answered gives `nothing`,
 * so the comic is written as it would have been, and its own request says what is wrong.
 */
const asking = <A, E, R>(
	send: (payload: CreateComicInput) => Effect.Effect<A, E, R>,
	nothing: A,
	{ input, episodeOf }: { readonly input: CreateComicInput; readonly episodeOf?: string },
) =>
	Effect.gen(function* () {
		const { askBeforeDrawing } = yield* readAiLoop;
		if (!askBeforeDrawing) {
			return nothing;
		}
		const { payload } = yield* comicRequest(input, episodeOf);
		return yield* send(payload);
	}).pipe(Effect.orElseSucceed(() => nothing));

/** Asks the AI what it would ask about the story (#884). */
export class AskStoryQuestions extends Command.Service<AskStoryQuestions>()(
	'tusch/comics/AskStoryQuestions',
	{ args: ARGS, success: StoryQuestionsResultSchema },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | KeyValueStore.KeyValueStore>();
			const api = yield* comicsApi;
			return (args) =>
				asking((payload) => api.storyQuestions({ payload }), NOTHING_TO_ASK, args).pipe(
					Effect.provideContext(services),
				);
		}),
	);
}

/** Asks the AI for the comic's outline, one line per page (#885). */
export class OutlineStory extends Command.Service<OutlineStory>()('tusch/comics/OutlineStory', {
	args: ARGS,
	success: StoryOutlineResultSchema,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | KeyValueStore.KeyValueStore>();
			const api = yield* comicsApi;
			return (args) =>
				asking((payload) => api.storyOutline({ payload }), NO_OUTLINE, args).pipe(
					Effect.provideContext(services),
				);
		}),
	);
}
