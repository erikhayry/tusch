// The comic file "Back up or move to another browser" saves and Import reads (REQ-90, REQ-493).
// v1 wrote the same envelope, so its files import too.
import { Schema } from 'effect';

/** Identifies the file; an importer refuses anything else (REQ-90-2). */
export const COMIC_FILE_FORMAT = 'tusch-comic';
/** The envelope's version: a newer one is refused with its own message (REQ-493-5). */
export const COMIC_FILE_VERSION = 1;

/** Why a chosen file wasn't imported. Nothing is saved for any of them (REQ-493-3 … REQ-493-6). */
export const ImportFailureReasonSchema = Schema.Literals([
	'notComicFile',
	'damaged',
	'newerVersion',
	'noStorage',
]);
export type ImportFailureReason = typeof ImportFailureReasonSchema.Type;

/** The file wasn't imported, and why. */
export class ImportComicFailure extends Schema.TaggedError<ImportComicFailure>()(
	'ImportComicFailure',
	{ reason: ImportFailureReasonSchema },
) {}

/** The import's answer: the new comic, and whether the library already had the one it copies. */
export const ImportedComicSchema = Schema.Struct({
	comicId: Schema.String,
	copy: Schema.Boolean,
});
