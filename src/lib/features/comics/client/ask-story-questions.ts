// What the AI asks about a story before it writes the comic (#884,
// docs/canvas-editor/ai-loop/design.md, "A new comic").
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { CreateComicInputSchema } from '#lib/features/comics/contracts/create-comic.ts';
import {
	type StoryQuestionsResult,
	StoryQuestionsResultSchema,
} from '#lib/features/comics/contracts/story-questions.ts';
import { comicsApi } from '#lib/features/panels/client/panel-image-request.ts';
import { readAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import type { ComicRepository } from './comic-commands';
import { comicRequest } from './comic-request';

const NOTHING_TO_ASK: StoryQuestionsResult = { found: '', questions: [] };

/**
 * Asks the AI what it would ask about the story. It never fails: with "Ask before drawing"
 * off nothing is sent, and a request that can't be sent or answered is nothing to ask, so the
 * comic is written as it would have been, and its own request says what is wrong.
 */
export class AskStoryQuestions extends Command.Service<AskStoryQuestions>()(
	'tusch/comics/AskStoryQuestions',
	{
		args: {
			input: CreateComicInputSchema,
			/** The comic this one is the next episode of, as `CreateComic` takes it. */
			episodeOf: Schema.optionalKey(Schema.String),
		},
		success: StoryQuestionsResultSchema,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | KeyValueStore.KeyValueStore>();
			const api = yield* comicsApi;
			return ({ input, episodeOf }) =>
				Effect.gen(function* () {
					const { askBeforeDrawing } = yield* readAiLoop;
					if (!askBeforeDrawing) {
						return NOTHING_TO_ASK;
					}
					const { payload } = yield* comicRequest(input, episodeOf);
					return yield* api.storyQuestions({ payload });
				}).pipe(
					Effect.orElseSucceed(() => NOTHING_TO_ASK),
					Effect.provideContext(services),
				);
		}),
	);
}
