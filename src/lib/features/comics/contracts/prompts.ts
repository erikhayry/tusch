// What the client sends the server about a comic's characters and panels: the stored
// shapes without their images, which the prompts never need.
import { Schema, Struct } from 'effect';
import { CharacterSchema, PanelSchema } from '#lib/types/comic.ts';

export const CharacterPromptSchema = CharacterSchema.mapFields(Struct.omit(['images']));
export type CharacterPrompt = typeof CharacterPromptSchema.Type;

export const PanelPromptSchema = PanelSchema.mapFields((fields) => ({
	...Struct.omit(fields, ['image', 'imageCropIds', 'previousImage']),
	hasImage: Schema.Boolean,
}));
export type PanelPrompt = typeof PanelPromptSchema.Type;

/** The user's standing instructions from Settings, added to every request (REQ-372-3). */
export const GlobalInstructionsSchema = Schema.optionalKey(Schema.String);

/** The comic's own instructions, sent only when it has some (REQ-372-3). */
export const OptionalComicInstructionsSchema = Schema.optionalKey(Schema.String);

/** A reference image the browser sends, as a data URL. */
export const DataUrlSchema = Schema.String.check(Schema.isStartingWith('data:image/'));
