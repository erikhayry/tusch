import { Layer, Schema } from 'effect';
import { Component, Head, UiSchema } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { PrintComic } from '#lib/features/comics/client/print-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { ComicSchema } from '#lib/types/comic.ts';
import { shareActionOf, shareMenu } from '../share-menu/share-menu';
import { DownloadComic } from './download-comic';
import { ReaderContent } from './reader-content';
import { endCount } from './reading-order';
import styles from './reader.module.css';
import kit from '../kit/controls.module.css';

/** Where the three actions are: the bar, and again on the end card (REQ-299-2). */
const PlaceSchema = Schema.Literals(['bar', 'end']);
type Place = typeof PlaceSchema.Type;

/** The Reader's Download menu offers every way out (docs/v2/ux-proposal.md, "Reader"). */
const ACTIONS = ['file', 'print', 'backup'] as const;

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
			const action = shareActionOf(value);
			if (action._tag === 'None') {
				return closed;
			}
			switch (action.value) {
				case 'file':
					return closed.run(DownloadComic.make({ title, comic }));
				case 'backup':
					return closed.run(ExportComic.make({ title, comic }));
				case 'print':
					return closed.run(PrintComic.make({}));
			}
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
				.class(kit.button)
				.attr('href', AppRoute.Comic.href({ params: { comicId: comic.id } }))
				.children(m.backToEditing()),
			shareMenu(h, {
				key: `download-${place}`,
				open: model.downloadOpen === place,
				actions: ACTIONS,
				trigger: m.download(),
				triggerClass: kit.button,
				onOpen: () => ReaderMessage.OpenedDownload({ place }),
				onClose: () => ReaderMessage.ClosedDownload(),
				onPick: (value) => ReaderMessage.PickedDownload({ value }),
			}),
			h.a.class(kit.button).attr('href', AppRoute.Library.href()).children(m.library()),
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
					// The end card repeats the bar's three actions and leads into the next episode
					// (REQ-299-2, docs/v2/ux-proposal.md, "Reader").
					h.section
						.class(styles.end)
						.attr('aria-label', m.theEnd())
						.children(
							h.p.class(styles.theEnd).children(m.theEnd()),
							h.p.class(styles.count).children(endCount(comic)),
							h.div.class(styles.actions).children(
								...actions('end'),
								// The way into the series: a new comic with these characters (REQ-499-1).
								// A kids comic has none: the composer would make a grown-up comic (#759).
								comic.kids
									? null
									: h.a
											.class(kit.button)
											.attr('href', AppRoute.Composer.href({ search: { episodeOf: comic.id } }))
											.children(m.makeNextEpisode()),
							),
						),
				),
		);
	},
});

export const Reader = ReaderNoDeps.pipe(
	Component.provide(Layer.mergeAll(PrintComic.layer, DownloadComic.layer, ExportComic.layer)),
);
