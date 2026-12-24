// Undo and Redo of a comic's text and title (#808), its pages, looks and image format (#809).
// Local only: no request.
import { Schema } from 'effect';
import {
	BoxLooksSchema,
	ComicPageSchema,
	DialogueSchema,
	ImageFormatSchema,
} from '#lib/types/comic.ts';

/**
 * What a step of Undo or Redo puts back: one panel's text, the comic's title or writer, its pages (their
 * layouts and where each panel is), the looks of its boxes, or its image format. `null` is a
 * look or a format that was never chosen. A step only holds data: no image is made or removed.
 */
export const TextStateSchema = Schema.TaggedUnion({
	Panel: {
		panelId: Schema.String,
		captions: Schema.Array(Schema.String),
		dialogue: Schema.Array(DialogueSchema),
		visualDescription: Schema.String,
	},
	Title: { title: Schema.String },
	/** Empty for none. */
	Writer: { writer: Schema.String },
	Pages: { pages: Schema.Array(ComicPageSchema) },
	Looks: { boxLooks: Schema.NullOr(BoxLooksSchema) },
	ImageFormat: { imageFormat: Schema.NullOr(ImageFormatSchema) },
});
export type TextState = typeof TextStateSchema.Type;

export const RestoreTextInputSchema = Schema.Struct({
	comicId: Schema.String,
	state: TextStateSchema,
});
