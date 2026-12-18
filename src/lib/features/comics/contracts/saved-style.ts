// The styles the user saved from a generated one, kept only in this browser (REQ-604).
import { Schema } from 'effect';
import { CustomStyleSchema } from './create-comic';
import { StyleNameSchema } from './generate-style';

/** v1's key: styles saved before v2 are still read (docs/v2/ux-proposal.md, "Saved comics from v1"). */
export const SAVED_STYLES_STORAGE_KEY = 'saved_styles_db';

/** v1's shape: `picture` names the example picture's file in OPFS. */
export const SavedStyleSchema = Schema.Struct({
	id: Schema.String.check(Schema.isMinLength(1)),
	name: StyleNameSchema,
	description: CustomStyleSchema,
	picture: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1))),
});
export type SavedStyle = typeof SavedStyleSchema.Type;

/** What Save style keeps: the generated name and picture, and the description as it reads now. */
export const SaveStyleInputSchema = Schema.Struct({
	name: StyleNameSchema,
	description: CustomStyleSchema,
	/** Base64 WebP, as the server sent it. */
	picture: Schema.optionalKey(Schema.String),
});
