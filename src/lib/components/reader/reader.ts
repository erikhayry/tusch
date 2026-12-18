import { Layer, Schema } from 'effect';
import { Component, Head, UiSchema } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';
import { Menu } from 'effect/ui/kit';
import { PrintComic } from '#lib/features/comics/client/print-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { ComicSchema } from '#lib/types/comic.ts';
import { DownloadComic } from './download-comic';
import { ReaderContent } from './reader-content';
import { panelCount } from './reading-order';
import styles from './reader.module.css';

/** Where the three actions are: the bar, and again on the end card (REQ-299-2). */
const PlaceSchema = Schema.Literals(['bar', 'end']);
type Place = typeof PlaceSchema.Type;

/**
 * The Download menu's items, each with its note (docs/v2/ux-proposal.md, "Share and export
 * menu"); #654 adds the backup. Built per draw, so the labels follow the language.
 */
const downloads = () => [
	{ value: 'file' as const, label: m.downloadFile(), note: m.downloadFileNote() },
	{ value: 'print' as const, label: m.printOrSavePdf(), note: m.printNote() },
];

/** How far the page must scroll before the bar fades or comes back, in CSS pixels. */
const SCROLL_STEP = 8;

export const ReaderMessage = UiSchema.TaggedEnum({
	Scrolled: { top: Schema.Number },
	Tapped: {},
	FocusedBar: { within: Schema.Boolean },
	LeftBar: { within: Schema.Boolean },
	OpenedDownload: { place: PlaceSchema },
	ClosedDownload: {},
	PickedDownload: { value: Schema.String },
});

/**
 * The Reader: the finished comic as a reader sees it, with nothing to edit
 * (docs/v2/ux-proposal.md, "Reader"). Its own bar fades while reading; the comic follows
 * (`ReaderContent`), then an end card with the bar's actions (REQ-299).
 */
export const ReaderNoDeps = Html.component({
	name: 'Reader',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema }),
	model: Schema.Struct({
		/** The page's scroll position at the last scroll. */
		top: Schema.Number,
		/** The bar fades while reading, and comes back on scroll-up, a tap or focus (REQ-87-1). */
		barHidden: Schema.Boolean,
		/** While it holds focus, the bar never fades. */
		barFocused: Schema.Boolean,
		downloadOpen: Schema.NullOr(PlaceSchema),
	}),
	message: ReaderMessage,
}).make({
	init: () => ({ top: 0, barHidden: false, barFocused: false, downloadOpen: null }),
	update: {
		Scrolled: ($, { top }) => {
			const { model } = $;
			if (Math.abs(top - model.top) < SCROLL_STEP) {
				return model;
			}
			const down = top > model.top;
			return $.evolve({
				top: () => top,
				barHidden: () => down && !model.barFocused && model.downloadOpen === null,
			});
		},
		Tapped: ($) => $.evolve({ barHidden: () => false }),
		FocusedBar: ($, { within }) =>
			within ? $.model : $.evolve({ barFocused: () => true, barHidden: () => false }),
		LeftBar: ($, { within }) => (within ? $.model : $.evolve({ barFocused: () => false })),
		OpenedDownload: ($, { place }) => $.evolve({ downloadOpen: () => place }),
		ClosedDownload: ($) => $.evolve({ downloadOpen: () => null }),
		// The browser's print dialog opens over the page; nothing comes back.
		PickedDownload: ($, { value }) => {
			const closed = $.evolve({ downloadOpen: () => null });
			const { title, comic } = $.props;
			if (value === 'file') {
				return closed.run(DownloadComic.make({ title, comic }));
			}
			return value === 'print' ? closed.run(PrintComic.make({})) : closed;
		},
	},
	subscriptions: () => [
		HtmlSubscription.onWindow('scroll', ({ top }) => ReaderMessage.Scrolled({ top })),
	],
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const { comic, title } = h.props;
		/** Back to editing, Download and Library, in that order on screen and by Tab (REQ-474-1). */
		const actions = (place: Place) => [
			h.a
				.class(styles.action)
				.attr('href', AppRoute.Comic.href({ params: { comicId: comic.id } }))
				.children(m.backToEditing()),
			Menu(h, {
				key: `download-${place}`,
				props: { open: model.downloadOpen === place, items: downloads() },
				onEmit: {
					RequestedOpen: () => ReaderMessage.OpenedDownload({ place }),
					RequestedClose: () => ReaderMessage.ClosedDownload(),
					Picked: ({ value }) => ReaderMessage.PickedDownload({ value }),
					Highlighted: () => undefined,
					RequestedQuery: () => undefined,
					Settled: () => undefined,
				},
				view: (parts) =>
					h.div.class(styles.menu).children(
						parts.trigger({ element: h.button.class(styles.action) }).children(m.download()),
						parts.positioner(h.div.class(styles.positioner)).children(
							parts.popup(h.div.class(styles.popup)).children(
								...downloads().map(({ value, label, note }) =>
									parts
										.item({ element: h.div.class(styles.item), value })
										.children(
											h.span.class(styles.itemLabel).children(label),
											h.span.class(styles.itemNote).children(note),
										),
								),
								// Local-first as a reason to trust it: nothing leaves until you take it out.
								h.p.class(styles.privacy).children(m.downloadPrivacy()),
							),
						),
					),
			}),
			h.a.class(styles.action).attr('href', AppRoute.Library.href()).children(m.library()),
		];

		return h.div.class(styles.reader).children(
			// The Reader's own bar, in place of the header: the page's only banner (REQ-299-1).
			h.header
				.class(styles.bar, model.barHidden && styles.hidden)
				.on('focusin', ({ within }) => ReaderMessage.FocusedBar({ within }))
				.on('focusout', ({ within }) => ReaderMessage.LeftBar({ within }))
				.children(h.div.class(styles.actions).children(...actions('bar'))),
			h.main
				.class(styles.main)
				.on('click', () => ReaderMessage.Tapped())
				.children(
					ReaderContent(h, { props: { title, comic } }),
					// The end card repeats the bar's three actions (REQ-299-2).
					h.section
						.class(styles.end)
						.attr('aria-label', m.theEnd())
						.children(
							h.p.class(styles.theEnd).children(m.theEnd()),
							h.p.class(styles.count).children(panelCount(comic)),
							h.div.class(styles.actions).children(...actions('end')),
						),
				),
		);
	},
});

export const Reader = ReaderNoDeps.pipe(
	Component.provide(Layer.mergeAll(PrintComic.layer, DownloadComic.layer)),
);
