// Other ways to say a caption, a line or a scene (#887): the AI reads the text with the
// panels around it and suggests up to three, each with a few words on how it differs
// (docs/canvas-editor/ai-loop/design.md, "Text").
import { Schema } from 'effect';
import {
	GlobalInstructionsSchema,
	OptionalComicInstructionsSchema,
} from '../../comics/contracts/prompts';
import { StoryPanelSchema } from '../../comics/contracts/story-check';

/** Which of a panel's texts the suggestions are for. */
export const SuggestedTextSchema = Schema.Literals(['caption', 'line', 'scene']);
export type SuggestedText = typeof SuggestedTextSchema.Type;

/** The most suggestions one request gives. */
export const SUGGESTIONS_MAX = 3;
/** Longer than any text the editor keeps in a box or a scene. */
const SUGGESTED_TEXT_MAX_LENGTH = 4000;

export const TextSuggestionsInputSchema = Schema.Struct({
	kind: SuggestedTextSchema,
	/** The text as it is now. */
	text: Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(SUGGESTED_TEXT_MAX_LENGTH)),
	/** Who says the line, by name. */
	speaker: Schema.optionalKey(Schema.String),
	title: Schema.String,
	/** The panel the text is in, and the ones around it, so a suggestion fits the story. */
	panel: StoryPanelSchema,
	before: Schema.optionalKey(StoryPanelSchema),
	after: Schema.optionalKey(StoryPanelSchema),
	globalInstructions: GlobalInstructionsSchema,
	comicInstructions: OptionalComicInstructionsSchema,
});
export type TextSuggestionsInput = typeof TextSuggestionsInputSchema.Type;

/** One other way to say it, and how it differs in a few words: "Shorter". */
export const TextSuggestionSchema = Schema.Struct({ text: Schema.String, note: Schema.String });
export type TextSuggestion = typeof TextSuggestionSchema.Type;

/** `suggestions` is empty when the AI had none. */
export const TextSuggestionsResultSchema = Schema.Struct({
	suggestions: Schema.Array(TextSuggestionSchema).check(Schema.isMaxLength(SUGGESTIONS_MAX)),
});
export type TextSuggestionsResult = typeof TextSuggestionsResultSchema.Type;

/**
 * The suggestions worth showing, whatever the model returned: those with some text that
 * isn't the text as it is or an earlier suggestion, cut to the most a request gives.
 */
export const textSuggestions = (
	answered: ReadonlyArray<TextSuggestion>,
	current: string,
): TextSuggestion[] => {
	const seen = new Set([current.trim()]);
	return answered
		.flatMap(({ text, note }): TextSuggestion[] => {
			const said = text.trim();
			if (said === '' || seen.has(said)) {
				return [];
			}
			seen.add(said);
			return [{ text: said, note: note.trim() }];
		})
		.slice(0, SUGGESTIONS_MAX);
};
