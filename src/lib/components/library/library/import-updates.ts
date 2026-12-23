// Importing a comic from its file.
import { Command, Component, Router } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { ImportComic } from '#lib/features/comics/client/import-comic-file.ts';
import { AppRoute } from '#lib/routes.ts';
import { LibraryDef, LibraryMessage } from './model';

/** The file input the side panel's Import opens; dropping a file on the Library also works. */
export const ImportInput = Html.ref('Library.importInput', 'input');

export const Navigation = Router.navigable(AppRoute);

/** Importing a comic from its file. */
export const importUpdates = {
	// The file picker opens within the key press or click that asked for it, as the browser
	// requires.
	ChoseImport: LibraryDef.update('ChoseImport', ($) =>
		$.model.importing ? $.model : $.run(HtmlCommand.showPicker(ImportInput, () => Component.noop)),
	),
	PickedImport: LibraryDef.update('PickedImport', ($, { file }) =>
		$.model.importing
			? $.model
			: $.evolve({ importing: true, importError: () => null, restored: () => null }).run(
					ImportComic.make({ file }).pipe(
						Command.match({
							onSuccess: (result) =>
								'comicId' in result
									? LibraryMessage.Imported(result)
									: LibraryMessage.RestoredBackup(result),
							onFailure: ({ reason }) => LibraryMessage.FailedImport({ reason }),
						}),
					),
				),
	),
	RejectedImport: LibraryDef.update('RejectedImport', ($) =>
		$.evolve({ importError: () => 'notComicFile' as const, restored: () => null }),
	),
	// The copy opens at once; its page says it is a copy when the library had the comic.
	Imported: LibraryDef.update('Imported', ($, { comicId, copy }) =>
		$.evolve({ importing: false }).run(
			Navigation.Comic.push({
				params: { comicId },
				search: copy ? { imported: 'copy' as const } : {},
			}).pipe(Command.asNoop),
		),
	),
	// A backup brings many comics, so none opens: the Library says what came in.
	RestoredBackup: LibraryDef.update('RestoredBackup', ($, restored) =>
		$.evolve({ importing: false, restored: () => restored }),
	),
	FailedImport: LibraryDef.update('FailedImport', ($, { reason }) =>
		$.evolve({ importing: false, importError: () => reason }),
	),
};
