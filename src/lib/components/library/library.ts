import { Layer, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Head } from 'effect/ui';
import { FileDrop } from 'effect/ui/kit';
import { DeleteComic } from '#lib/features/comics/client/delete-comic.ts';
import { ImportComic } from '#lib/features/comics/client/import-comic-file.ts';
import type { ImportFailureReason } from '#lib/features/comics/contracts/comic-file.ts';
import { seriesOf } from '#lib/features/comics/client/series.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { FirstRun } from '../first-run/first-run';
import styles from './library.module.css';
import { ALL_COMICS } from './filters';
import { titleOf } from './tiles';
import { LibraryDef, LibraryMessage, type LibraryModel } from './library/model';
import { Heading, deleteUpdates } from './library/delete-updates';
import { Navigation, importUpdates } from './library/import-updates';
import { TileActionSchema, shelf } from './library/tile';
import { COMIC_FILE_TYPES, sidePanel } from './library/side-panel';
import { cards } from './library/ways-to-start';
import { banner } from './library/banner';

/** Each refusal in its own words, with what to do next. */
const IMPORT_FAILURES = {
	notComicFile: () => m.importNotComicFile(),
	damaged: () => m.importDamagedFile(),
	newerVersion: () => m.importNewerVersion(),
	noStorage: () => m.importNoStorage(),
} satisfies Record<ImportFailureReason, () => string>;

/** Asks before a comic is deleted. */
const deleteDialog = LibraryDef.fragment((h, model: LibraryModel, comics: ReadonlyArray<Comic>) => {
	const confirming = comics.find(({ id }) => id === model.confirming);
	// Deleting a series' first comic hands the series to the next one (REQ-533-4).
	const series = confirming ? seriesOf(comics, confirming.id) : undefined;
	const heir = series?.comics[0]?.id === confirming?.id ? series?.comics[1] : undefined;
	return confirmDialog(h, {
		open: confirming !== undefined,
		title: m.deleteComicTitle({ title: confirming ? titleOf(confirming) : '' }),
		description: heir
			? `${m.deleteComicDescription()} ${m.deleteSeriesHead({ title: titleOf(heir) })}`
			: m.deleteComicDescription(),
		confirm: m.deleteComicConfirm(),
		onCancel: () => LibraryMessage.CancelledDelete(),
		onConfirm: LibraryMessage.ConfirmedDelete(),
		onSettled: LibraryMessage.SettledDeleteDialog(),
	});
});

/**
 * The Library at `/` (docs/v2/ux-proposal.md, "Library and series"): the comics as tiles,
 * each with Read, Edit and a menu with Delete, which asks first. The App provides its query.
 */
export const LibraryNoDeps = LibraryDef.make({
	init: () => ({
		menuFor: null,
		confirming: null,
		refocus: null,
		deleting: false,
		failed: false,
		importing: false,
		importError: null,
		openSeries: null,
		filter: ALL_COMICS,
		fanned: null,
	}),
	update: {
		...deleteUpdates,
		...importUpdates,
		OpenedMenu: ($, { comicId }) => $.evolve({ menuFor: () => comicId }),
		ClosedMenu: ($) => $.evolve({ menuFor: () => null }),
		PickedAction: ($, { comicId, action }) => {
			const picked = Schema.decodeUnknownOption(TileActionSchema)(action);
			const closed = $.evolve({ menuFor: () => null });
			if (picked._tag === 'None') {
				return closed;
			}
			// New episode opens the composer with this comic's characters (REQ-499).
			return picked.value === 'episode'
				? closed.run(
						Navigation.Composer.push({ search: { episodeOf: comicId } }).pipe(Command.asNoop),
					)
				: closed.evolve({ confirming: () => comicId, failed: false });
		},
		FannedCover: ($, { comicId }) =>
			$.model.fanned === comicId ? $.model : $.evolve({ fanned: () => comicId }),
		// Choosing a filter moves no focus (#788).
		PickedFilter: ($, { value }) => $.evolve({ filter: () => value, openSeries: () => null }),
		ToggledSeries: ($, { key, open }) => $.evolve({ openSeries: () => (open ? key : null) }),
	},
	head: () => [Head.title(m.yourComics())],
	view: (h, model) => {
		const comics = AsyncResult.isSuccess(h.queries.comics) ? h.queries.comics.value : [];
		const count = comics.length;
		// The whole Library takes a dropped comic file; Import chooses one (docs/v2/ux-proposal.md,
		// "Import").
		return h.div.class(styles.layout).children(
			sidePanel(h, model, comics),
			FileDrop(h, {
				props: { accept: COMIC_FILE_TYPES, disabled: model.importing },
				onEmit: {
					Picked: ({ files: [file] }) =>
						file === undefined ? undefined : LibraryMessage.PickedImport({ file }),
					Rejected: () => LibraryMessage.RejectedImport(),
				},
				view: (drop) =>
					drop.root(h.main.class(styles.root)).children(
						// Above the main heading, while there is no comic yet (REQ-234-2, REQ-532-2).
						// Keyed, so the heading below stays the same element as it appears, and keeps
						// focus after the last comic is deleted (REQ-225-5).
						AsyncResult.isSuccess(h.queries.comics) && count === 0
							? FirstRun(h, { key: 'first-run' })
							: null,
						cards(h),
						h.div
							.class(styles.header)
							.key('header')
							.children(
								h.div.class(styles.heading).children(
									h.h1
										.class(styles.h1)
										.attr('tabindex', '-1')
										.ref(Heading)
										.children(m.yourComics()),
									// The number for the eye; the words for a screen reader (REQ-295-2).
									h.span.class(styles.count).attr('aria-hidden', 'true').children(String(count)),
									h.span
										.class(styles.visuallyHidden)
										.children(count === 1 ? m.comicCountOne() : m.comicCount({ count })),
								),
							),
						model.importError === null
							? null
							: h.p
									.class(styles.alert)
									.attr('role', 'alert')
									.children(IMPORT_FAILURES[model.importError]()),
						h.p
							.class(styles.visuallyHidden)
							.attr('role', 'status')
							.children(model.importing ? m.importing() : ''),
						model.failed
							? h.p.class(styles.alert).attr('role', 'alert').children(m.comicNotDeleted())
							: null,
						AsyncResult.match(h.queries.comics, {
							onInitial: () => null,
							onFailure: () => h.p.attr('role', 'alert').children(m.comicsUnreadable()),
							onSuccess: ({ value }) =>
								value.length === 0
									? h.p.class(styles.empty).children(m.emptyLibrary())
									: [banner(h, model, value), shelf(h, model, value)],
						}),
						deleteDialog(h, model, comics),
					),
			}),
		);
	},
});

export const Library = LibraryNoDeps.pipe(
	Component.provide(Layer.mergeAll(DeleteComic.layer, ImportComic.layer)),
);
