// A new panel the AI writes into a comic at an index (REQ-71-1).
import { Schema } from 'effect';
import { PanelSchema } from '#lib/types/comic.ts';
import {
	GlobalInstructionsSchema,
	OptionalComicInstructionsSchema,
	PanelPromptSchema,
} from '../../comics/contracts/prompts';

export const CreatePanelInputSchema = Schema.Struct({
	comicId: Schema.String,
	panels: Schema.Array(PanelPromptSchema),
	index: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
	/** What should happen in the new panel; empty means nothing in particular (REQ-445-3). */
	instruction: Schema.optionalKey(Schema.String),
	comicInstructions: OptionalComicInstructionsSchema,
	globalInstructions: GlobalInstructionsSchema,
});
export type CreatePanelInput = typeof CreatePanelInputSchema.Type;

export const CreatePanelResultSchema = Schema.Struct({
	comicId: Schema.String,
	index: Schema.Int,
	panel: PanelSchema,
});
