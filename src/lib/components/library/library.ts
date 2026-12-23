import { Layer, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Collapsible, FileDrop, Menu, RadioGroup } from 'effect/ui/kit';
import { FileUp, Settings as SettingsIcon } from 'lucide';
import { DeleteComic } from '#lib/features/comics/client/delete-comic.ts';
import { ImportComic } from '#lib/features/comics/client/import-comic-file.ts';
import {
	type ImportFailureReason,
	ImportFailureReasonSchema,
} from '#lib/features/comics/contracts/comic-file.ts';
import { ListComics } from '#lib/features/comics/client/list-comics.ts';
import { seriesOf, type ShelfEntry } from '#lib/features/comics/client/series.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { StoredImage } from '../stored-image/stored-image';
import { FirstRun } from '../first-run/first-run';
import { HeaderHeight } from '../header/header-height';
import { NoteOpening, OPENING } from '../opening';
import { icon } from '../icon/icon';
import { PreferencesNoDeps } from '../preferences/preferences';
import { type ComposerMode, newComicDialogId } from '../composer/composer-input';
import styles from './library.module.css';
import { activeFilterOf, ALL_COMICS, filtersOf, shelfUnder } from './filters';
import { bannerOf, detailsOf, EAGER_COVERS, fanOf, focusAfterDelete, titleOf } from './tiles';
import kit from '../kit/controls.module.css';

/** The tile menu's items (docs/v2/ux-proposal.md, "Library and series"). */
const TileActionSchema = Schema.Literals(['episode', 'delete']);
/** Built per draw, so the labels follow the language. */
const tileActions = () => [
	{ value: 'episode' as const, label: m.newEpisode() },
	{ value: 'delete' as const, label: m.deleteAction() },
];

/**
 * The ways to start a comic, as cards above the comics (#787): each opens the composer on
 * its tab. Built per draw, so the words follow the language.
 */
const waysToStart = (): ReadonlyArray<{
	readonly key: ComposerMode;
	readonly title: string;
	readonly hint: string;
	readonly href: string;
}> => [
	{ key: 'full', title: m.fullComic(), hint: m.fullComicHint(), href: AppRoute.Composer.href() },
	{
		key: 'strip',
		title: m.quickStrip(),
		hint: m.quickStripCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'strip' } }),
	},
	{
		key: 'written',
		title: m.writeMyOwn(),
		hint: m.writeMyOwnCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'written' } }),
	},
	{
		key: 'kids',
		title: m.kidsComic(),
		hint: m.kidsComicCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'kids' } }),
	},
	{
		key: 'episode',
		title: m.newEpisode(),
		hint: m.newEpisodeCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'episode' } }),
	},
];

const Heading = Html.ref('Library.heading', 'h1');
/** The file input the side panel's Import opens; dropping a file on the Library also works. */
const ImportInput = Html.ref('Library.importInput', 'input');
/** Each tile's menu button, by comic id: focus comes back to it, or moves to the next one. */
const MenuButton = Html.ref('Library.menuButton', 'button');
/** The banner's title, which describes its two links. */
const BANNER_TITLE_ID = 'library-banner-title';

/** Each series' Open series button, by its group: focus goes there when a closed one has it. */
const SeriesButton = Html.ref('Library.seriesButton', 'button');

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
	FailedImport: { reason: ImportFailureReasonSchema },
	ToggledSeries: { key: Schema.String, open: Schema.Boolean },
	ChoseImport: {},
	PickedFilter: { value: Schema.String },
	/** The pointer or focus came to a tile: its cover fans out (#826). */
	FannedCover: { comicId: Schema.String },
});

const LibraryModel = Schema.Struct({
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

/** Each refusal in its own words, with what to do next. */
const IMPORT_FAILURES = {
	notComicFile: () => m.importNotComicFile(),
	damaged: () => m.importDamagedFile(),
	newerVersion: () => m.importNewerVersion(),
	noStorage: () => m.importNoStorage(),
} satisfies Record<ImportFailureReason, () => string>;

/** A comic file is JSON; any other file is refused as not one (REQ-493-3). */
const COMIC_FILE_TYPES = ['.json', 'application/json'];

const Navigation = Router.navigable(AppRoute);

const settled = () => LibraryMessage.Settled();
const focusMenuButton = (comicId: string) => HtmlCommand.focus(MenuButton.at(comicId), settled);

/**
 * The Library at `/` (docs/v2/ux-proposal.md, "Library and series"): the comics as tiles,
 * each with Read, Edit and a menu with Delete, which asks first. The App provides its query.
 */
export const LibraryNoDeps = Html.component({
	name: 'Library',
	model: LibraryModel,
	message: LibraryMessage,
	queries: { comics: { query: ListComics, args: () => ({}) } },
	// Read only so a language switch in Settings, over the library, redraws it in the new
	// language (REQ-294-3, #793).
	reads: { preferences: PreferencesNoDeps },
}).make({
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
		// The file picker opens within the key press or click that asked for it, as the browser
		// requires.
		ChoseImport: ($) =>
			$.model.importing
				? $.model
				: $.run(HtmlCommand.showPicker(ImportInput, () => Component.noop)),
		FannedCover: ($, { comicId }) =>
			$.model.fanned === comicId ? $.model : $.evolve({ fanned: () => comicId }),
		// Choosing a filter moves no focus (#788).
		PickedFilter: ($, { value }) => $.evolve({ filter: () => value, openSeries: () => null }),
		ToggledSeries: ($, { key, open }) => $.evolve({ openSeries: () => (open ? key : null) }),
		// Focus goes back to the menu button the dialog was opened from (REQ-454-1).
		CancelledDelete: ($) => {
			const comicId = $.model.confirming;
			return $.evolve({
				confirming: () => null,
				refocus: () => (comicId === null ? null : { target: 'menu' as const, id: comicId }),
			});
		},
		ConfirmedDelete: ($) => {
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
			const refocus =
				next === null
					? { target: 'heading' as const, id: '' }
					: series && series.key !== $.model.openSeries
						? { target: 'series' as const, id: series.key }
						: { target: 'menu' as const, id: next };
			return $.evolve({ deleting: true }).run(
				DeleteComic.make({ comicId }).pipe(
					Command.match({
						onSuccess: () => LibraryMessage.DeletedComic({ refocus }),
						onFailure: () => LibraryMessage.FailedDelete(),
					}),
				),
			);
		},
		DeletedComic: ($, { refocus }) =>
			$.evolve({ confirming: () => null, deleting: false, refocus: () => refocus }),
		// The comic is still there: focus goes back to its menu button.
		FailedDelete: ($) => {
			const comicId = $.model.confirming;
			return $.evolve({
				confirming: () => null,
				deleting: false,
				failed: true,
				refocus: () => (comicId === null ? null : { target: 'menu' as const, id: comicId }),
			});
		},
		// The dialog has closed and the page is no longer inert: now focus can move (#731).
		SettledDeleteDialog: ($) => {
			const { refocus } = $.model;
			const next = $.evolve({ refocus: () => null });
			if (refocus === null) {
				return next;
			}
			return next.run(
				refocus.target === 'heading'
					? HtmlCommand.focus(Heading, settled)
					: refocus.target === 'series'
						? HtmlCommand.focus(SeriesButton.at(refocus.id), settled)
						: focusMenuButton(refocus.id),
			);
		},
		Settled: ($) => $.model,
		PickedImport: ($, { file }) =>
			$.model.importing
				? $.model
				: $.evolve({ importing: true, importError: () => null }).run(
						ImportComic.make({ file }).pipe(
							Command.match({
								onSuccess: ({ comicId, copy }) => LibraryMessage.Imported({ comicId, copy }),
								onFailure: ({ reason }) => LibraryMessage.FailedImport({ reason }),
							}),
						),
					),
		RejectedImport: ($) => $.evolve({ importError: () => 'notComicFile' as const }),
		// The copy opens at once; its page says it is a copy when the library had the comic.
		Imported: ($, { comicId, copy }) =>
			$.evolve({ importing: false }).run(
				Navigation.Comic.push({
					params: { comicId },
					search: copy ? { imported: 'copy' as const } : {},
				}).pipe(Command.asNoop),
			),
		FailedImport: ($, { reason }) => $.evolve({ importing: false, importError: () => reason }),
	},
	head: () => [Head.title(m.yourComics())],
	view: (h, model) => {
		const comics = AsyncResult.isSuccess(h.queries.comics) ? h.queries.comics.value : [];

		const cover = (comic: Comic, index: number) => {
			const shown = comic.cover?.portrait ?? comic.cover?.landscape;
			// The cover only repeats the title, so a screen reader skips it (REQ-235-1).
			return h.div
				.class(styles.cover)
				.attrs({ 'aria-hidden': 'true', [OPENING.cover]: '' })
				.children(
					shown
						? StoredImage(h, {
								key: shown.src,
								props: {
									src: shown.src,
									alt: '',
									width: shown.width,
									height: shown.height,
									// Every cover is blurred until it comes into view (#902); only the later
									// ones are left to the browser's lazy loading (REQ-235-3).
									lazy: true,
									loading: index >= EAGER_COVERS ? 'lazy' : 'eager',
								},
							})
						: h.span.class(styles.coverTitle).children(titleOf(comic)),
					// Its panels, to flick through while the pointer or focus is on the tile (#826).
					model.fanned === comic.id
						? h.span
								.key('fan')
								.class(styles.fan)
								.children(
									fanOf(comic).map(({ src, width, height }) =>
										h.span
											.key(src)
											.class(styles.fanPicture)
											.children(
												StoredImage(h, {
													key: `fan-${src}`,
													props: { src, alt: '', width, height },
												}),
											),
									),
								)
						: null,
				);
		};

		/** The comic made last, over the comics (#826). Its pictures are decoration. */
		const banner = (value: ReadonlyArray<Comic>) => {
			const found = activeFilterOf(value, model.filter) === ALL_COMICS ? bannerOf(value) : null;
			if (found === null) {
				return null;
			}
			const { comic, pictures, slanted, missing, next } = found;
			const params = { comicId: comic.id };
			return h.section
				.key('banner')
				.class(styles.banner)
				.attr('aria-label', m.latestComic())
				.children(
					h.div.class(styles.bannerText).children(
						h.p.class(styles.bannerTitle).attr('id', BANNER_TITLE_ID).children(titleOf(comic)),
						h.p.children(
							missing === 0
								? m.everyPanelDrawn()
								: missing === 1
									? m.panelsWithoutImageOne()
									: m.panelsWithoutImageMany({ count: missing }),
						),
						h.div.class(styles.actions).children(
							h.a
								.class(kit.button, kit.primary)
								.attrs({
									href:
										next === null
											? AppRoute.Comic.href({ params })
											: AppRoute.Panel.href({ params: { ...params, panelId: next } }),
									'aria-describedby': BANNER_TITLE_ID,
								})
								.children(m.keepDrawing()),
							h.a
								.class(kit.button)
								.attrs({
									href: AppRoute.Reader.href({ params }),
									'aria-describedby': BANNER_TITLE_ID,
								})
								.children(m.read()),
						),
					),
					h.div
						.class(styles.bannerPictures)
						.attrs({ 'aria-hidden': 'true', ...(slanted ? { 'data-slanted': '' } : {}) })
						.children(
							pictures.map(({ src, width, height }) =>
								h.span
									.key(src)
									.class(styles.bannerPicture)
									.children(
										StoredImage(h, {
											key: `banner-${src}`,
											props: { src, alt: '', width, height, lazy: true },
										}),
									),
							),
						),
				);
		};

		const menu = (comic: Comic) =>
			Menu(h, {
				key: comic.id,
				props: { open: model.menuFor === comic.id, items: tileActions() },
				onEmit: {
					RequestedOpen: () => LibraryMessage.OpenedMenu({ comicId: comic.id }),
					RequestedClose: () => LibraryMessage.ClosedMenu(),
					Picked: ({ value }) => LibraryMessage.PickedAction({ comicId: comic.id, action: value }),
					Highlighted: () => undefined,
					RequestedQuery: () => undefined,
					Settled: () => undefined,
				},
				view: (parts) =>
					h.div.class(styles.menu).children(
						parts
							.trigger({ element: h.button.class(kit.button).ref(MenuButton.at(comic.id)) })
							.attr('aria-label', m.moreForComic({ title: titleOf(comic) }))
							.children(m.more()),
						parts
							.positioner(h.div.class(styles.positioner))
							.children(
								parts
									.popup(h.div.class(kit.popup))
									.children(
										tileActions().map(({ value, label }) =>
											parts.item({ element: h.div.class(kit.item), value }).children(label),
										),
									),
							),
					),
			});

		const tile = (comic: Comic, index: number) => {
			const title = titleOf(comic);
			return h.li
				.key(comic.id)
				.class(styles.tile)
				.on('pointerenter', () => LibraryMessage.FannedCover({ comicId: comic.id }))
				.on('focusin', () => LibraryMessage.FannedCover({ comicId: comic.id }))
				.children(
					cover(comic, index),
					h.h2.class(styles.title).children(title),
					h.p.class(styles.details).children(
						// A kids comic's tile carries a badge (docs/v2/ux-proposal.md, "Decisions for kids mode").
						comic.kids ? h.span.class(styles.badge).children(m.kidsBadge()) : null,
						detailsOf(comic),
					),
					h.div.class(styles.actions).children(
						h.a
							.class(kit.button)
							.attrs({
								href: AppRoute.Reader.href({ params: { comicId: comic.id } }),
								'aria-label': m.readComic({ title }),
							})
							.children(m.read()),
						h.a
							.class(kit.button)
							.attrs({
								href: AppRoute.Comic.href({ params: { comicId: comic.id } }),
								'aria-label': m.editComic({ title }),
								// The cover moves from here onto the canvas (#832).
								[OPENING.opens]: '',
							})
							.children(m.edit()),
						menu(comic),
					),
				);
		};

		/**
		 * A series as one stacked tile, labelled with its first comic's title and the episode count
		 * (REQ-533-1). Open series lists the episodes in the order they were made, each a tile of
		 * its own, with New episode after the last.
		 */
		const seriesTile = (entry: Extract<ShelfEntry, { _tag: 'Series' }>, index: number) => {
			const [first] = entry.comics;
			const last = entry.comics.at(-1);
			if (first === undefined || last === undefined) {
				return null;
			}
			const title = titleOf(first);
			const open = model.openSeries === entry.key;
			const headingId = `series-${entry.key}`;
			return Collapsible(h, {
				key: `series-${entry.key}`,
				props: { open },
				onEmit: {
					Toggled: ({ open: next }) => LibraryMessage.ToggledSeries({ key: entry.key, open: next }),
					Settled: () => undefined,
				},
				view: (parts) =>
					parts.root(h.li.class(styles.series)).children(
						h.div
							.class(styles.seriesCard)
							.children(
								h.div.class(styles.stack).children(cover(first, index)),
								h.h2.class(styles.title).attr('id', headingId).children(title),
								h.p.class(styles.details).children(m.episodeCount({ count: entry.comics.length })),
								h.div
									.class(styles.actions)
									.children(
										parts
											.trigger(
												h.button
													.class(kit.button)
													.ref(SeriesButton.at(entry.key))
													.attr('aria-label', m.openSeriesOf({ title })),
											)
											.children(m.openSeries()),
									),
							),
						parts.panel(h.div.class(styles.episodes))?.children(
							h.ol
								.class(styles.grid)
								.attr('aria-labelledby', headingId)
								.children(
									entry.comics.map((comic, at) => tile(comic, index + at)),
									h.li.key('new-episode').children(
										h.a
											.class(styles.newEpisode)
											.attr('href', AppRoute.Composer.href({ search: { episodeOf: last.id } }))
											.children(m.newEpisode()),
									),
								),
						),
					),
			});
		};

		const shelf = (value: ReadonlyArray<Comic>) =>
			h.ul
				.class(styles.grid)
				.onMount(NoteOpening())
				.children(
					shelfUnder(value, model.filter).map((entry, index) =>
						entry._tag === 'Single' ? tile(entry.comic, index) : seriesTile(entry, index),
					),
				);

		const confirming = comics.find(({ id }) => id === model.confirming);
		// Deleting a series' first comic hands the series to the next one (REQ-533-4).
		const series = confirming ? seriesOf(comics, confirming.id) : undefined;
		const heir = series?.comics[0]?.id === confirming?.id ? series?.comics[1] : undefined;
		const dialog = confirmDialog(h, {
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

		// The side panel stands in for the header on this screen (#787): the wordmark, Import and
		// Settings. On a phone it is a bar at the top, kept in view.
		// The filters, a Kit radio group named "Show": the arrow keys move and pick, and picking
		// moves no focus (#788). Only what holds a comic is offered.
		const offered = filtersOf(comics);
		const active = activeFilterOf(comics, model.filter);
		const filters = AsyncResult.isSuccess(h.queries.comics)
			? RadioGroup(h, {
					key: 'filters',
					props: { value: active, items: offered.map(({ value }) => ({ value })) },
					onEmit: { Picked: ({ value }) => LibraryMessage.PickedFilter({ value }) },
					view: (group) =>
						group
							.root(h.div.class(styles.filters).attr('aria-label', m.libraryFilters()))
							.children(
								offered.map(({ value, label, count }) =>
									group
										.radio({ element: h.button.class(styles.filter).key(value), value })
										.children(
											h.span.class(styles.filterLabel).children(label),
											' ',
											h.span.class(styles.filterCount).children(String(count)),
										),
								),
							),
				})
			: null;

		// The page's banner, as the header is on every other view, so the landmarks match.
		const sidePanel = h.header
			.class(styles.side)
			.onMount(HeaderHeight())
			.children(
				h.div.class(styles.wordmark).children(m.tusch()),
				h.div.class(styles.sideNav).children(
					// Not disabled while a file imports: focus would drop to the page. Choosing it again
					// then does nothing (ChoseImport).
					h.button
						.class(styles.sideItem)
						.attrs({ type: 'button', 'aria-disabled': model.importing ? 'true' : undefined })
						.on('click', LibraryMessage.ChoseImport())
						.children(icon(h, FileUp), h.span.class(styles.sideLabel).children(m.importComic())),
					h.nav
						.attr('aria-label', m.mainNavigation())
						.children(
							h.a
								.class(styles.sideItem)
								.attr('href', AppRoute.Settings.href())
								.children(
									icon(h, SettingsIcon),
									h.span.class(styles.sideLabel).children(m.settings()),
								),
						),
				),
				filters,
				// Chosen through Import; a dropped file needs no input.
				h.input
					.class(styles.visuallyHidden)
					.ref(ImportInput)
					.attrs({
						type: 'file',
						accept: COMIC_FILE_TYPES.join(','),
						tabindex: '-1',
						'aria-hidden': 'true',
					})
					.disabled(model.importing)
					.on('change', ({ files: [file] }) =>
						file === undefined ? undefined : LibraryMessage.PickedImport({ file }),
					),
			);

		const cards = h.ul
			.class(styles.cards)
			.attr('aria-label', m.waysToStart())
			.children(
				waysToStart().map(({ key, title, hint, href }) =>
					h.li.key(key).children(
						h.a
							.class(styles.card)
							.attr('href', href)
							// Where focus goes when New comic on this kind closes (#838).
							.attr('data-final-focus', newComicDialogId(key))
							// Named by what it shows, both lines; the space keeps them apart in the name
							// (WCAG 2.5.3, label in name). The grid doesn't draw it.
							.children(
								h.span.class(styles.cardTitle).children(title),
								' ',
								h.span.class(styles.cardHint).children(hint),
							),
					),
				),
			);

		const count = comics.length;
		// The whole Library takes a dropped comic file; Import chooses one (docs/v2/ux-proposal.md,
		// "Import").
		return h.div.class(styles.layout).children(
			sidePanel,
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
						cards,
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
									: [banner(value), shelf(value)],
						}),
						dialog,
					),
			}),
		);
	},
});

export const Library = LibraryNoDeps.pipe(
	Component.provide(Layer.mergeAll(DeleteComic.layer, ImportComic.layer)),
);
