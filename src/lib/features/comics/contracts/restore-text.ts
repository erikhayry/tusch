// Undo and Redo of a comic's text and title (#808). Local only: no request.
import { Schema } from 'effect';
import { DialogueSchema } from '#lib/types/comic.ts';

/** What a step of Undo or Redo puts back: one panel's text, or the comic's title. */
export const TextStateSchema = Schema.TaggedUnion({
	Panel: {
		panelId: Schema.String,
		captions: Schema.Array(Schema.String),
		dialogue: Schema.Array(DialogueSchema),
		visualDescription: Schema.String,
	},
	Title: { title: Schema.String },
});
export type TextState = typeof TextStateSchema.Type;

export const RestoreTextInputSchema = Schema.Struct({
	comicId: Schema.String,
	state: TextStateSchema,
});
