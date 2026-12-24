// A comic on the shelf: its cover, what it is and what to do with it, and a series as one tile.
import { Schema } from 'effect';
import { Collapsible, Menu } from 'effect/ui/kit';
import type { ShelfEntry } from '#lib/features/comics/client/series.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { StoredImage } from '../../stored-image/stored-image';
import { NoteOpening, OPENING } from '../../opening';
import styles from './comics.module.css';
import { shelfUnder } from '../filters';
import { detailsOf, EAGER_COVERS, fanOf, titleOf } from '../tiles';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { LibraryDef, LibraryMessage, type LibraryModel } from './model';
import { MenuButton, SeriesButton } from './delete-updates';

/** The tile menu's items (docs/v2/ux-proposal.md, "Library and series"). */
export const TileActionSchema = Schema.Literals(['episode', 'delete']);
/** Built per draw, so the labels follow the language. */
const tileActions = () => [
	{ value: 'episode' as const, label: m.newEpisode() },
	{ value: 'delete' as const, label: m.deleteAction() },
];

/** A comic's cover, and its panels to flick through. */
const cover = LibraryDef.fragment((h, model: LibraryModel, comic: Comic, index: number) => {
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
});

/** A tile's More menu. */
const menu = LibraryDef.fragment((h, model: LibraryModel, comic: Comic) => {
	return Menu(h, {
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
							.popup(h.div.class(surface.popup))
							.children(
								tileActions().map(({ value, label }) =>
									parts.item({ element: h.div.class(kit.item), value }).children(label),
								),
							),
					),
			),
	});
});

/** One comic. */
const tile = LibraryDef.fragment((h, model: LibraryModel, comic: Comic, index: number) => {
	const title = titleOf(comic);
	return h.li
		.key(comic.id)
		.class(styles.tile)
		.on('pointerenter', () => LibraryMessage.FannedCover({ comicId: comic.id }))
		.on('focusin', () => LibraryMessage.FannedCover({ comicId: comic.id }))
		.children(
			cover(h, model, comic, index),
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
				menu(h, model, comic),
			),
		);
});

/** A series as one stacked tile, labelled with its first comic's title and the episode count
 * (REQ-533-1). Open series lists the episodes in the order they were made, each a tile of
 * its own, with New episode after the last. */
const seriesTile = LibraryDef.fragment(
	(h, model: LibraryModel, entry: Extract<ShelfEntry, { _tag: 'Series' }>, index: number) => {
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
							h.div.class(styles.stack).children(cover(h, model, first, index)),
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
								entry.comics.map((comic, at) => tile(h, model, comic, index + at)),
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
	},
);

/** The comics, each a tile, a series as one. */
export const shelf = LibraryDef.fragment((h, model: LibraryModel, value: ReadonlyArray<Comic>) => {
	return h.ul
		.class(styles.grid)
		.onMount(NoteOpening())
		.children(
			shelfUnder(value, model.filter).map((entry, index) =>
				entry._tag === 'Single'
					? tile(h, model, entry.comic, index)
					: seriesTile(h, model, entry, index),
			),
		);
});
