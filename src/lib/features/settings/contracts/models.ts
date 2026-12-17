// The text and image models: the lists the key may use, and the two the user chose
// (REQ-030).
import { Schema } from 'effect';

export const ModelListsSchema = Schema.Struct({
	text: Schema.Array(Schema.String),
	image: Schema.Array(Schema.String),
});
export type ModelLists = typeof ModelListsSchema.Type;

/** The two pickers, named once (docs/rules/code-style.md, "Fixed value sets"). */
export const ModelKindSchema = Schema.Literals(['textModel', 'imageModel']);
export type ModelKind = typeof ModelKindSchema.Type;

const ModelIdSchema = Schema.Trim.check(Schema.isNonEmpty());

export const SaveModelsInputSchema = Schema.Struct({
	textModel: ModelIdSchema,
	imageModel: ModelIdSchema,
});
