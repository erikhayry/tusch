// The comic's title and image format, and its ways out.
import { Schema } from 'effect';
import { Command, Router } from 'effect/ui';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { RenameComic } from '#lib/features/comics/client/rename-comic.ts';
import { recorded, titleStep } from '#lib/features/comics/client/text-history.ts';
import { SetImageFormat } from '#lib/features/comics/client/set-image-format.ts';
import { ComicTitleSchema } from '#lib/features/comics/contracts/rename-comic.ts';
import { AppRoute } from '#lib/routes.ts';
import { ComicModeSchema, modeOf } from '#lib/types/comic.ts';
import { DownloadComic } from '../../reader/download-comic';
import { shareActionOf } from '../../share-menu/share-menu';
import { CanvasCover } from '../canvas-refs';
import { focusOn } from './focus';
import { WorkspaceDef } from './model';
import { WorkspaceEvents, WorkspaceMessage } from './messages';
import { MORE_SETTINGS } from './title-bar';

export const Navigation = Router.navigable(AppRoute);

/** The comic's title and image format, and its ways out. */
export const titleUpdates = {
	ChangedTitle: WorkspaceDef.update('ChangedTitle', ($, { text }) =>
		$.evolve({ draftTitle: () => text, titleError: () => null }),
	),
	// Enter or leaving the field saves, at once (#806); spaces around the title go, and an empty
	// one is refused next to the field, keeping the old title.
	SubmittedTitle: WorkspaceDef.update('SubmittedTitle', ($) => {
		const { draftTitle } = $.model;
		if (draftTitle === null || $.model.renaming) {
			return $.model;
		}
		const title = Schema.decodeUnknownOption(ComicTitleSchema)(draftTitle);
		if (title._tag === 'None') {
			return $.evolve({ titleError: () => 'empty' as const });
		}
		if (title.value === $.props.comic.title) {
			return $.evolve({ draftTitle: () => null, titleError: () => null });
		}
		const step = titleStep($.props.comic.title, title.value);
		return $.evolve({ renaming: true }).run(
			RenameComic.make({ comicId: $.props.comic.id, title: title.value }).pipe(
				Command.match({
					onSuccess: () => WorkspaceMessage.RenamedComic({ step }),
					onFailure: () => WorkspaceMessage.FailedRename(),
				}),
				// The new title is in the comic before the draft goes, so it never flashes back.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// Escape puts the title back, and nothing is saved.
	CancelledTitle: WorkspaceDef.update('CancelledTitle', ($) =>
		$.evolve({ draftTitle: () => null, titleError: () => null }),
	),
	RenamedComic: WorkspaceDef.update('RenamedComic', ($, { step }) =>
		$.evolve({
			draftTitle: () => null,
			renaming: false,
			titleError: () => null,
			history: (history) => recorded(history, step),
			said: () => null,
		}),
	),
	FailedRename: WorkspaceDef.update('FailedRename', ($) =>
		$.evolve({ renaming: false, titleError: () => 'notSaved' as const }),
	),
	ShowedLibraryTip: WorkspaceDef.update('ShowedLibraryTip', ($, { open }) =>
		$.evolve({ libraryTip: open }),
	),
	OpenedDetails: WorkspaceDef.update('OpenedDetails', ($) =>
		$.evolve({
			details: true,
			list: () => null,
			pickedFormat: () => null,
			formatStatus: () => null,
		}),
	),
	// On a phone the cover opened it, and its link on the canvas was drawn anew as it was chosen,
	// so the Drawer can't find it: focus goes back to it here (#1109). A quick strip has no cover
	// there; its sheet has a button of its own.
	ClosedDetails: WorkspaceDef.update('ClosedDetails', ($) => {
		const closed = $.evolve({ details: false });
		const { comic, selection } = $.props;
		const fromCover = !$.model.wide && selection._tag === 'Cover' && comic.layout !== 'strip';
		return fromCover ? closed.run(focusOn(CanvasCover)) : closed;
	}),
	OpenedShare: WorkspaceDef.update('OpenedShare', ($) => $.evolve({ shareOpen: true })),
	ClosedShare: WorkspaceDef.update('ClosedShare', ($) => $.evolve({ shareOpen: false })),
	PickedShare: WorkspaceDef.update('PickedShare', ($, { value }) => {
		const closed = $.evolve({ shareOpen: false });
		const { title, comic } = $.props;
		if (value === MORE_SETTINGS) {
			return closed.run(Navigation.Settings.push().pipe(Command.asNoop));
		}
		const action = shareActionOf(value);
		if (action._tag === 'None') {
			return closed;
		}
		return action.value === 'backup'
			? closed.run(ExportComic.make({ title, comic }))
			: closed.run(DownloadComic.make({ title, comic }));
	}),
	// A pick applies at once, with no Save button, as Settings' choices do.
	PickedImageFormat: WorkspaceDef.update('PickedImageFormat', ($, { value }) => {
		// A stored "Landscape only" comic is in Pages mode, so picking Pages leaves it be.
		const format = Schema.decodeUnknownOption(ComicModeSchema)(value);
		const shown = modeOf($.model.pickedFormat ?? $.props.comic.imageFormat);
		if (format._tag === 'None' || format.value === shown) {
			return $.model;
		}
		return $.evolve({ pickedFormat: () => format.value, formatStatus: () => null }).run(
			SetImageFormat.make({ comicId: $.props.comic.id, imageFormat: format.value }).pipe(
				Command.match({
					onSuccess: () => WorkspaceMessage.SavedImageFormat(),
					onFailure: () => WorkspaceMessage.FailedImageFormat(),
				}),
				// The pick shows as the comic's format before the status says it is saved.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	SavedImageFormat: WorkspaceDef.update('SavedImageFormat', ($) =>
		$.evolve({ formatStatus: () => 'saved' as const }),
	),
	// The choice goes back to the format the comic still has.
	FailedImageFormat: WorkspaceDef.update('FailedImageFormat', ($) =>
		$.evolve({ pickedFormat: () => null, formatStatus: () => 'notSaved' as const }),
	),
	// The panel image draws them, one after another in the status bar; the App holds it (#898).
	PressedDrawLandscapes: WorkspaceDef.update('PressedDrawLandscapes', ($) =>
		$.props.drawing === null ? $.emit(WorkspaceEvents.AskedLandscapes()) : $.model,
	),
};
