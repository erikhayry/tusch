// The Library's Model and Messages, and its definition, which its handlers and the parts of its view are written with.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { RestoredBackupSchema } from '#lib/features/comics/contracts/library-backup.ts';
import { ImportFailureReasonSchema } from '#lib/features/comics/contracts/comic-file.ts';
import { ListComics } from '#lib/features/comics/client/list-comics.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';

/** What takes focus once the delete dialog has closed. */
const RefocusSchema = Schema.Struct({
	target: Schema.Literals(['menu', 'series', 'heading']),
	id: Schema.String,
});

export const LibraryMessage = UiSchema.TaggedEnum({
	OpenedMenu: { comicId: Schema.String },
	ClosedMenu: {},
	PickedAction: { comicId: Schema.String, action: Schema.String },
	CancelledDelete: {},
	ConfirmedDelete: {},
	DeletedComic: { refocus: RefocusSchema },
	FailedDelete: {},
	SettledDeleteDialog: {},
	Settled: {},
	PickedImport: { file: Schema.instanceOf(File) },
	RejectedImport: {},
	Imported: { comicId: Schema.String, copy: Schema.Boolean },
	/** A backup was read: how many of its comics came in (#290). */
	RestoredBackup: RestoredBackupSchema.fields,
	FailedImport: { reason: ImportFailureReasonSchema },
	ToggledSeries: { key: Schema.String, open: Schema.Boolean },
	ChoseImport: {},
	PickedFilter: { value: Schema.String },
	/** The pointer or focus came to a tile: its cover fans out (#826). */
	FannedCover: { comicId: Schema.String },
});

export const LibraryModel = Schema.Struct({
	/** The comic whose tile menu is open. */
	menuFor: Schema.NullOr(Schema.String),
	/** The comic the delete dialog asks about. */
	confirming: Schema.NullOr(Schema.String),
	/**
	 * Where focus goes once the delete dialog has closed: moving it while the dialog still
	 * closes left it on the page behind, which is inert, or on the removed menu item (#731).
	 */
	refocus: Schema.NullOr(RefocusSchema),
	/** A delete is running, so a second confirm does nothing. */
	deleting: Schema.Boolean,
	failed: Schema.Boolean,
	/** A file is being imported, so another one waits until it is done. */
	importing: Schema.Boolean,
	/** Why the last file wasn't imported, until the next one (REQ-493-3 … REQ-493-6). */
	importError: Schema.NullOr(ImportFailureReasonSchema),
	/** What the last file brought in when it was a backup, until the next one (#290). */
	restored: Schema.NullOr(RestoredBackupSchema),
	/** The series whose episodes are listed, by its group. */
	openSeries: Schema.NullOr(Schema.String),
	/**
	 * The side panel's filter (#788): "all", "strips" or "series:" and a series' key. Not
	 * remembered: the Library opens on all comics.
	 */
	filter: Schema.String,
	/**
	 * The tile whose cover has its panel pictures to flick through: the one the pointer or focus
	 * came to last (#826). Only that one loads them, so a large library opens as fast as before.
	 */
	fanned: Schema.NullOr(Schema.String),
});
export type LibraryModel = typeof LibraryModel.Type;

export const settled = () => LibraryMessage.Settled();

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const LibraryDef = Html.component({
	name: 'Library',
	model: LibraryModel,
	message: LibraryMessage,
	queries: { comics: { query: ListComics, args: () => ({}) } },
	// Read only so a language switch in Settings, over the library, redraws it in the new
	// language (REQ-294-3, #793).
	reads: { preferences: PreferencesNoDeps },
});
