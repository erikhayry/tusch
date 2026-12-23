// What the AI asks and says about a comic's text: questions and an outline before it is written, the
// story check after, and other ways to say one text. Any answer that can't be read is none.
import { Effect } from 'effect';
import type { CreateComicInput } from '#lib/features/comics/contracts/create-comic.ts';
import { askable } from '#lib/features/comics/contracts/questions.ts';
import {
	type StoryCheckInput,
	type StoryCheckResult,
	storyChecks,
} from '#lib/features/comics/contracts/story-check.ts';
import {
	type TextSuggestionsInput,
	type TextSuggestionsResult,
	textSuggestions,
} from '#lib/features/panels/contracts/text-suggestions.ts';
import {
	OUTLINE_LAYOUTS,
	outlineOf,
	type StoryOutline,
	type StoryOutlineResult,
} from '#lib/features/comics/contracts/story-outline.ts';
import {
	type StoryQuestionsResult,
	StoryQuestionsResultSchema,
} from '#lib/features/comics/contracts/story-questions.ts';
import type { ComicPage } from '#lib/types/comic.ts';
import { type AiCredentials, AiGateway, TEXT_SCHEMA } from '../ai/ai-gateway';
import {
	OutlineAnswerSchema,
	StoryCheckAnswerSchema,
	readAnswer,
	TextSuggestionsAnswerSchema,
} from './ai-output';
import {
	buildStoryQuestionsMessages,
	buildStoryCheckMessages,
	buildStoryOutlineMessages,
	buildTextSuggestionsMessages,
} from './story-messages';
import { toGenerationError } from './results';

const NO_STORY_QUESTIONS: StoryQuestionsResult = { found: '', questions: [] };

/**
 * The questions before a comic is written (#884): the model reads the source, a link by
 * itself as when it writes, and asks about the story. An answer that can't be read counts as
 * nothing to ask, never as a failure the user sees.
 */
export const askStoryQuestions = Effect.fn('askStoryQuestions')(function* (
	input: CreateComicInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.storyQuestions,
				responseSchema: StoryQuestionsResultSchema,
				messages: buildStoryQuestionsMessages(input),
				webSearch: input.url !== undefined,
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { found, questions } = yield* readAnswer(StoryQuestionsResultSchema, output).pipe(
		Effect.orElseSucceed(() => NO_STORY_QUESTIONS),
	);
	return { found, questions: askable(questions) };
});

/**
 * The outline before a comic is written (#885): one line per page with its number of panels.
 * An answer that can't be read is no outline, never a failure the user sees.
 */
export const outlineStory = Effect.fn('outlineStory')(function* (
	input: CreateComicInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.storyOutline,
				responseSchema: OutlineAnswerSchema,
				messages: buildStoryOutlineMessages(input),
				webSearch: input.url !== undefined,
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { pages } = yield* readAnswer(OutlineAnswerSchema, output).pipe(
		Effect.orElseSucceed(() => ({ pages: [] })),
	);
	return { pages: outlineOf(pages) } satisfies StoryOutlineResult;
});

/**
 * The pages an outline gives a comic (#885): each page's layout by its count, filled with the
 * panels in order. Panels the model wrote beyond the outline get a page each, and a page it
 * wrote too few for keeps empty places.
 */
export const pagesFromOutline = (
	outline: StoryOutline,
	panelIds: ReadonlyArray<string>,
): ComicPage[] => {
	let next = 0;
	const pages = outline.map(({ panels }): ComicPage => {
		const slots = Array.from({ length: panels }, (_, at) => panelIds[next + at] ?? null);
		next += panels;
		return { layout: OUTLINE_LAYOUTS[panels], slots, side: [] };
	});
	return [
		...pages.filter(({ slots }) => slots.some((id) => id !== null)),
		...panelIds.slice(next).map((id): ComicPage => ({ layout: 'one', slots: [id], side: [] })),
	];
};

/**
 * The check after a comic is written (#886): the model reads its panels and points out what a
 * reader would notice, each with one panel's new text. An answer that can't be read counts
 * as nothing to report, never as a failure the user sees.
 */
export const checkStory = Effect.fn('checkStory')(function* (
	input: StoryCheckInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.storyCheck,
				responseSchema: StoryCheckAnswerSchema,
				messages: buildStoryCheckMessages(input),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { checks } = yield* readAnswer(StoryCheckAnswerSchema, output).pipe(
		Effect.orElseSucceed(() => ({ checks: [] })),
	);
	return { checks: storyChecks(checks, input) } satisfies StoryCheckResult;
});

/**
 * Other ways to say a caption, a line or a scene (#887). An answer that can't be read counts
 * as no suggestions, never as a failure the user sees.
 */
export const suggestTexts = Effect.fn('suggestTexts')(function* (
	input: TextSuggestionsInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.textSuggestions,
				responseSchema: TextSuggestionsAnswerSchema,
				messages: buildTextSuggestionsMessages(input),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { suggestions } = yield* readAnswer(TextSuggestionsAnswerSchema, output).pipe(
		Effect.orElseSucceed(() => ({ suggestions: [] })),
	);
	return {
		suggestions: textSuggestions(suggestions, input.text),
	} satisfies TextSuggestionsResult;
});
