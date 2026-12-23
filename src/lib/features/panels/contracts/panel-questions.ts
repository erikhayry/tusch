// What the AI asks before it draws a panel (#880): it reads the brief, says in one line what
// it will draw, and asks only about what is unclear.
import { Schema } from 'effect';
import {
	CharacterPromptSchema,
	DataUrlSchema,
	GlobalInstructionsSchema,
	OptionalComicInstructionsSchema,
} from '../../comics/contracts/prompts';
import { questionOf } from '../../comics/contracts/questions';
import { PanelImagePromptSchema } from './create-panel-image';

export const PanelQuestionsInputSchema = Schema.Struct({
	panel: PanelImagePromptSchema,
	/** The panels before and after it, for continuity: time of day, clothes, who is there. */
	before: Schema.optionalKey(PanelImagePromptSchema),
	after: Schema.optionalKey(PanelImagePromptSchema),
	characters: Schema.Array(CharacterPromptSchema),
	/** The names of the characters whose look is attached as a reference. */
	attached: Schema.Array(Schema.String),
	instructions: Schema.String,
	globalInstructions: GlobalInstructionsSchema,
	comicInstructions: OptionalComicInstructionsSchema,
	/** The panel's current image, when it has one. */
	image: Schema.optionalKey(DataUrlSchema),
	/**
	 * Set before a landscape is drawn from an approved portrait (#882): `image` is that
	 * portrait, and the one question at most is about what the wider frame shows.
	 */
	framing: Schema.optionalKey(Schema.Literal(true)),
});
export type PanelQuestionsInput = typeof PanelQuestionsInputSchema.Type;

/**
 * An answer, and the sentence it adds to the scene when it changes what the scene says, so
 * the next redraw starts from it; `null` when the scene stands.
 */
const PanelAnswerSchema = Schema.Struct({
	text: Schema.String,
	scene: Schema.NullOr(Schema.String),
});

export const PanelQuestionSchema = questionOf(PanelAnswerSchema);
export type PanelQuestion = typeof PanelQuestionSchema.Type;

/** `questions` is empty when nothing is unclear: `plan` alone then waits for Draw (#980). */
export const PanelQuestionsResultSchema = Schema.Struct({
	plan: Schema.String,
	questions: Schema.Array(PanelQuestionSchema),
});
export type PanelQuestionsResult = typeof PanelQuestionsResultSchema.Type;
