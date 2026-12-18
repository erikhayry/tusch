import { Schema } from 'effect';
import { Component, Head, UiSchema, type View } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';
import { Menu } from 'effect/ui/kit';
import { PrintComic } from '#lib/features/comics/client/print-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { ComicSchema, type Panel, type ResponsivePanelImage } from '#lib/types/comic.ts';
import { boxLookOf } from '../box-looks/box-looks';
import { StoredImage } from '../stored-image/stored-image';
import { ReaderPicture } from './reader-picture';
import { imageFormatOf, isPhoneShaped, readPanels } from './reading-order';
import styles from './reader.module.css';

/** Adds a box look's inline style (a user's own colour), when it has one. */
const styled = <B extends { readonly attr: (name: 'style', value: string) => B }>(
	box: B,
	style: string | null,
) => (style === null ? box : box.attr('style', style));

/** An empty panel's frame colour, cycled by its number; the cover has its own. */
const TONES = [styles.tone1, styles.tone2, styles.tone3] as const;

/** Where the three actions are: the bar, and again on the end card (REQ-299-2). */
const PlaceSchema = Schema.Literals(['bar', 'end']);
type Place = typeof PlaceSchema.Type;

/** The Download menu's items; #653 adds the downloaded file. */
/** Built per draw, so the labels follow the language. */
const downloads = () => [{ value: 'print' as const, label: m.printOrSavePdf() }];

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
 * (docs/v2/ux-proposal.md, "Reader"). The cover comes first with the title over it, then
 * each panel in reading order. Every picture is about a screen tall and as wide as the
 * Reader, cropped to fill; on a landscape screen a portrait-only picture is a centred box in
 * a phone's shape (REQ-417, REQ-459). Captions sit over the top of a picture and speech over
 * its bottom, in the comic's box looks (REQ-283, REQ-482).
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
			return value === 'print' ? closed.run(PrintComic.make({})) : closed;
		},
	},
	subscriptions: () => [
		HtmlSubscription.onWindow('scroll', ({ top }) => ReaderMessage.Scrolled({ top })),
	],
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const { comic, title } = h.props;
		const format = imageFormatOf(comic);

		const looks = {
			caption: boxLookOf(comic, 'caption'),
			speech: boxLookOf(comic, 'speech'),
			title: boxLookOf(comic, 'title'),
		};

		const image = (picture: ResponsivePanelImage) => {
			const { portrait, landscape, alt } = picture;
			if (portrait !== undefined && landscape !== undefined) {
				return ReaderPicture(h, {
					key: `${portrait.src}|${landscape.src}`,
					props: { portrait, landscape, alt },
				});
			}
			const shown = portrait ?? landscape;
			return shown === undefined
				? null
				: StoredImage(h, {
						key: shown.src,
						props: { src: shown.src, alt, width: shown.width, height: shown.height },
					});
		};

		/** A picture's box: its image, or an empty frame in `tone`, under what sits over it. */
		const frame = (
			picture: ResponsivePanelImage | undefined,
			tone: string,
			...over: View.Children<typeof ReaderMessage.Type, never>
		) =>
			h.div
				.class(styles.frame, isPhoneShaped(picture, format) && styles.phone)
				.children(
					picture === undefined
						? h.div.class(styles.empty, tone).attr('aria-hidden', 'true')
						: image(picture),
					...over,
				);

		const speakerOf = (characterId: string) =>
			comic.characters.find(({ id }) => id === characterId)?.name;

		/** Captions over the top, then speech over the bottom, in reading order (REQ-283-1). */
		const boxes = (panel: Panel) =>
			h.div.class(styles.boxes).children(
				panel.captions.length === 0
					? null
					: h.ul
							.class(styles.captions)
							.children(
								...panel.captions.map((caption) =>
									styled(h.li.class(...looks.caption.classes), looks.caption.style).children(
										caption,
									),
								),
							),
				panel.dialogue.length === 0
					? null
					: h.ul.class(styles.speech).children(
							...panel.dialogue.map(({ characterId, text }) => {
								// A line of someone no longer in the comic shows its text alone (REQ-283-3).
								const speaker = speakerOf(characterId);
								return styled(h.li.class(...looks.speech.classes), looks.speech.style).children(
									speaker === undefined ? null : h.strong(speaker),
									speaker === undefined ? null : ' ',
									text,
								);
							}),
						),
			);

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
					h.div
						.class(styles.menu)
						.children(
							parts.trigger({ element: h.button.class(styles.action) }).children(m.download()),
							parts
								.positioner(h.div.class(styles.positioner))
								.children(
									parts
										.popup(h.div.class(styles.popup))
										.children(
											downloads().map(({ value, label }) =>
												parts.item({ element: h.div.class(styles.item), value }).children(label),
											),
										),
								),
						),
			}),
			h.a.class(styles.action).attr('href', AppRoute.Library.href()).children(m.library()),
		];

		const panels = readPanels(comic);
		const count =
			comic.panels.length === 1
				? m.panelCountOne()
				: m.panelCountMany({ count: comic.panels.length });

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
					// The title is a box over the top of the cover, in the caption look's colours swapped
					// (REQ-283-5); without a cover, it sits over a frame in the cover's colour.
					h.div
						.class(styles.cover)
						.children(
							frame(
								comic.cover,
								styles.coverTone,
								h.div
									.class(styles.title)
									.children(
										styled(h.h1.class(...looks.title.classes), looks.title.style).children(title),
									),
							),
						),
					...panels.map(({ panel, number }) =>
						h.section
							.key(panel.id)
							.class(styles.panel)
							.children(
								h.h2.class(styles.visuallyHidden).children(m.panelNumber({ number })),
								frame(
									panel.image,
									TONES[(number - 1) % TONES.length] ?? styles.tone1,
									boxes(panel),
								),
							),
					),
					// The end card repeats the bar's three actions (REQ-299-2).
					h.section
						.class(styles.end)
						.attr('aria-label', m.theEnd())
						.children(
							h.p.class(styles.theEnd).children(m.theEnd()),
							h.p.class(styles.count).children(count),
							h.div.class(styles.actions).children(...actions('end')),
						),
				),
		);
	},
});

export const Reader = ReaderNoDeps.pipe(Component.provide(PrintComic.layer));
