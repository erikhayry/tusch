// A custom style made from a few words: a name, a description and an example picture (REQ-602).
import { Schema } from 'effect';
import { CUSTOM_STYLE_MAX_LENGTH } from '#lib/types/comic.ts';
import { CustomStyleSchema } from './create-comic';
import { GlobalInstructionsSchema } from './prompts';

/** A saved style's name titles its card (REQ-604-1); v1 kept the same limit. */
export const STYLE_NAME_MAX_LENGTH = 40;
export const StyleNameSchema = Schema.Trim.check(
	Schema.isMinLength(1),
	Schema.isMaxLength(STYLE_NAME_MAX_LENGTH),
);

export const GenerateStyleInputSchema = Schema.Struct({
	/** Trimmed first, so spaces alone aren't a few words (REQ-602-2). */
	words: Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(CUSTOM_STYLE_MAX_LENGTH)),
	globalInstructions: GlobalInstructionsSchema,
});
export type GenerateStyleInput = typeof GenerateStyleInputSchema.Type;

export const GenerateStyleResultSchema = Schema.Struct({
	name: StyleNameSchema,
	/** Checked like a description the user types (REQ-97-2). */
	description: CustomStyleSchema,
	/** Base64 WebP; left out when only the description could be made (REQ-602-6). */
	picture: Schema.optionalKey(Schema.String),
});
