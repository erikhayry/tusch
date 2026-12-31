// Tests only: each text answer the server asks for, with the schema its use case sends and
// reads it with. A new `TEXT_SCHEMA` name fails the typecheck until it is added here, so the
// gateways' tests ask for every one of them (docs/rules/code-style.md, "AI answers").
import type { Schema } from 'effect';
import { StoryQuestionsResultSchema } from '#lib/features/comics/contracts/story-questions.ts';
import { PanelQuestionsResultSchema } from '#lib/features/panels/contracts/panel-questions.ts';
import { PanelReviewResultSchema } from '#lib/features/panels/contracts/panel-review.ts';
import { CharacterBoxesSchema } from '#lib/types/comic.ts';
import type { TEXT_SCHEMA } from '../ai/ai-gateway';
import {
	AiPanelSchema,
	InitialComicSchema,
	MorePanelsAnswerSchema,
	OutlineAnswerSchema,
	StoryCheckAnswerSchema,
	StyleAnswerSchema,
	TextSuggestionsAnswerSchema,
} from './ai-output';

export const ANSWER_SCHEMAS = {
	initComic: InitialComicSchema,
	morePanels: MorePanelsAnswerSchema,
	createPanel: AiPanelSchema,
	fixCharacterCrop: CharacterBoxesSchema,
	styleDescription: StyleAnswerSchema,
	panelQuestions: PanelQuestionsResultSchema,
	panelReview: PanelReviewResultSchema,
	storyQuestions: StoryQuestionsResultSchema,
	storyOutline: OutlineAnswerSchema,
	storyCheck: StoryCheckAnswerSchema,
	textSuggestions: TextSuggestionsAnswerSchema,
} satisfies Record<(typeof TEXT_SCHEMA)[keyof typeof TEXT_SCHEMA], Schema.Top>;

/** Each answer's name with its schema, for a test per answer. */
export const ANSWERS = Object.entries(ANSWER_SCHEMAS) as ReadonlyArray<
	[keyof typeof ANSWER_SCHEMAS, Schema.Top]
>;
