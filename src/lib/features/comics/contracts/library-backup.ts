// The backup of the whole library (#290): every comic's file, one to a line, in one .json file.
// A line is read on its own, so a large library never has to fit in one string.
import { Schema } from 'effect';

const LIBRARY_BACKUP_FORMAT = 'tusch-library';
/** The envelope's version: a newer one is refused, as for a comic file. */
export const LIBRARY_BACKUP_VERSION = 1;

/** How a backup starts, which tells it from a comic file. */
export const BACKUP_START = `{"format":"${LIBRARY_BACKUP_FORMAT}"`;
/** The first line, with the number of comics, so a file cut short shows what it lost. */
export const backupHead = (count: number) =>
	`${BACKUP_START},"version":${LIBRARY_BACKUP_VERSION},"count":${count},"comics":[\n`;
/** What closes the first line's list, and so the last line. */
export const BACKUP_END = ']}';

/** The first line, once it is closed. */
export const BackupHeadSchema = Schema.Struct({
	format: Schema.Literal(LIBRARY_BACKUP_FORMAT),
	version: Schema.Number,
	count: Schema.Number,
});

/** What came out of a backup. The comics the library had are left as they were. */
export const RestoredBackupSchema = Schema.Struct({
	added: Schema.Number,
	had: Schema.Number,
	/** The comics that couldn't be read, or that the file was cut before. */
	damaged: Schema.Number,
	/** The browser ran out of space, so the rest wasn't read. */
	full: Schema.Boolean,
});
export type RestoredBackup = typeof RestoredBackupSchema.Type;
