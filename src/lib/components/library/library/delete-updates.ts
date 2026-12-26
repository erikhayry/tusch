// Deleting a comic: asking first, and where focus goes after.
import { AsyncResult } from 'effect/reactivity';
import { Command } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { DeleteComic } from '#lib/features/comics/client/delete-comic.ts';
import { seriesOf } from '#lib/features/comics/client/series.ts';
import { activeFilterOf, ALL_COMICS, shelfUnder } from '../filters';
import { focusAfterDelete } from '../tiles';
import { LibraryDef, LibraryMessage, settled } from './model';

export const Heading = Html.ref('Library.heading', 'h1');
/** Each tile's menu button, by comic id: focus comes back to it, or moves to the next one. */
export const MenuButton = Html.ref('Library.menuButton', 'button');

/** Each series' Open series button, by its group: focus goes there when a closed one has it. */
export const SeriesButton = Html.ref('Library.seriesButton', 'button');
const focusMenuButton = (comicId: string) => HtmlCommand.focus(MenuButton.at(comicId), settled);

/** Deleting a comic: asking first, and where focus goes after. */
/** Where focus goes once a comic is gone: the comic after it, its closed series, or the heading. */
const refocusAfter = (next: string | null, series: string | undefined, open: string | null) => {
	if (next === null) {
		return { target: 'heading' as const, id: '' };
	}
	return series !== undefined && series !== open
		? { target: 'series' as const, id: series }
		: { target: 'menu' as const, id: next };
};

export const deleteUpdates = {
	// Focus goes back to the menu button the dialog was opened from (REQ-454-1).
	CancelledDelete: LibraryDef.update('CancelledDelete', ($) => {
		const comicId = $.model.confirming;
		return $.evolve({
			confirming: () => null,
			refocus: () => (comicId === null ? null : { target: 'menu' as const, id: comicId }),
		});
	}),
	ConfirmedDelete: LibraryDef.update('ConfirmedDelete', ($) => {
		const comicId = $.model.confirming;
		if (comicId === null || $.model.deleting) {
			return $.model;
		}
		// Focus moves to the next comic's menu button, or to the heading when none is left
		// (REQ-225-5); the dialog's own button is gone. Worked out now, as the library may have
		// reloaded without the comic by the time it is deleted (#1018).
		const comics = AsyncResult.isSuccess($.queries.comics) ? $.queries.comics.value : [];
		// The next comic the filter shows: a hidden one has no menu button (#788).
		const shown = shelfUnder(comics, $.model.filter).flatMap((entry) =>
			entry._tag === 'Single' ? [entry.comic] : entry.comics,
		);
		const next = focusAfterDelete(
			shown.map(({ id }) => id),
			comicId,
		);
		// A comic in a closed series has no menu button on screen: its series' button has focus.
		// Only all comics stacks a series; the other filters show single tiles.
		const rest = comics.filter(({ id }) => id !== comicId);
		const stacked = activeFilterOf(comics, $.model.filter) === ALL_COMICS;
		const series = next === null || !stacked ? undefined : seriesOf(rest, next);
		const refocus = refocusAfter(next, series?.key, $.model.openSeries);
		return $.evolve({ deleting: true }).run(
			DeleteComic.make({ comicId }).pipe(
				Command.match({
					onSuccess: () => LibraryMessage.DeletedComic({ refocus }),
					onFailure: () => LibraryMessage.FailedDelete(),
				}),
			),
		);
	}),
	DeletedComic: LibraryDef.update('DeletedComic', ($, { refocus }) =>
		$.evolve({ confirming: () => null, deleting: false, refocus: () => refocus }),
	),
	// The comic is still there: focus goes back to its menu button.
	FailedDelete: LibraryDef.update('FailedDelete', ($) => {
		const comicId = $.model.confirming;
		return $.evolve({
			confirming: () => null,
			deleting: false,
			failed: true,
			refocus: () => (comicId === null ? null : { target: 'menu' as const, id: comicId }),
		});
	}),
	// The dialog has closed and the page is no longer inert: now focus can move (#731).
	SettledDeleteDialog: LibraryDef.update('SettledDeleteDialog', ($) => {
		const { refocus } = $.model;
		const next = $.evolve({ refocus: () => null });
		if (refocus === null) {
			return next;
		}
		if (refocus.target === 'heading') {
			return next.run(HtmlCommand.focus(Heading, settled));
		}
		return next.run(
			refocus.target === 'series'
				? HtmlCommand.focus(SeriesButton.at(refocus.id), settled)
				: focusMenuButton(refocus.id),
		);
	}),
	Settled: LibraryDef.update('Settled', ($) => $.model),
};
