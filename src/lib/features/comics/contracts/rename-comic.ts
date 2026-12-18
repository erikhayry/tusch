// Renaming a comic in the workspace's top bar (REQ-398). Local only: no request.
import { Schema } from 'effect';

/** A comic's title as typed: spaces around it go, and an empty one is refused. */
export const ComicTitleSchema = Schema.Trim.check(Schema.isNonEmpty());

export const RenameComicInputSchema = Schema.Struct({
	comicId: Schema.String,
	title: ComicTitleSchema,
});
