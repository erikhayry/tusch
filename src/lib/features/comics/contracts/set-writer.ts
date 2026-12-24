// Who made a comic, set in Cover and settings (#1030). Local only: no request.
import { Schema } from 'effect';

/** Room for several names, and short enough for a cover. */
export const WRITER_MAX_LENGTH = 100;

/** As typed: one name or several. Spaces around it go, and an empty one is no writer. */
export const ComicWriterSchema = Schema.Trim.check(Schema.isMaxLength(WRITER_MAX_LENGTH));

export const SetWriterInputSchema = Schema.Struct({
	comicId: Schema.String,
	writer: ComicWriterSchema,
});
