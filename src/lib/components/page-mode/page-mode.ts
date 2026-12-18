import { Layer, Schema } from 'effect';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { makeToggleGroup, ToggleGroup } from 'effect/ui/kit';
import { layoutPage, pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { MovePanel, SetPageLayout } from '#lib/features/pages/client/page-commands.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import {
	ComicSchema,
	type PageLayout,
	PageLayoutSchema,
	PANELS_PER_LAYOUT,
	type Panel,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { boxLookOf } from '../box-looks/box-looks';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { isTallCell } from '../reader/reading-order';
import { StoredImage } from '../stored-image/stored-image';
import { moveMenu, placeFrom } from '../workspace/move-menu';
import { LAYOUT_NAMES, layoutsFor, misfitNote } from '../workspace/page-layouts';
import styles from './page-mode.module.css';

/** How the canvas draws the page: as a wide screen or a phone shows it (REQ-496-6). */
const PreviewSchema = Schema.Literals(['wide', 'phone']);
type Preview = typeof PreviewSchema.Type;

const PREVIEWS: ReadonlyArray<{ readonly value: Preview; readonly label: () => string }> = [
	{ value: 'wide', label: () => m.previewWide() },
	{ value: 'phone', label: () => m.previewPhone() },
];

const LayoutGroup = makeToggleGroup({ value: PageLayoutSchema });
const PreviewGroup = makeToggleGroup({ value: PreviewSchema });

const PageModeModel = Schema.Struct({
	/** A layout picked but not saved: the canvas shows it, the comic doesn't have it yet. */
	draft: Schema.NullOr(PageLayoutSchema),
	/** The panel the inspector shows. */
	selected: Schema.NullOr(Schema.String),
	preview: PreviewSchema,
	moveOpen: Schema.Boolean,
	/** A save or a move is being written, so another waits (REQ-032). */
	busy: Schema.Boolean,
	failed: Schema.Boolean,
	/** Where the user tried to go with the layout unsaved; the leave dialog asks about it. */
	leaving: Schema.NullOr(Router.Attempt),
});
type PageModeModel = typeof PageModeModel.Type;

export const PageModeMessage = UiSchema.TaggedEnum({
	PickedLayout: { value: Schema.Array(PageLayoutSchema) },
	PickedPreview: { value: Schema.Array(PreviewSchema) },
	Selected: { value: Schema.Array(Schema.String) },
	PressedSave: {},
	PressedDiscard: {},
	Saved: {},
	Failed: {},
	OpenedMove: {},
	ClosedMove: {},
	PickedMove: { value: Schema.String },
	Moved: {},
	Leaving: { attempt: Router.Attempt },
	Stayed: {},
	SavedAndLeft: {},
	DiscardedAndLeft: {},
});

/** Changes to the pages are redrawn before the next one starts. */
const REDRAWN = '10 seconds';

/** Saves the picked layout: one domain command, one write (REQ-594-3). */
const save = (
	props: { readonly comic: { readonly id: string }; readonly page: number },
	layout: PageLayout,
) =>
	SetPageLayout.make({ comicId: props.comic.id, page: props.page - 1, layout }).pipe(
		Command.match({
			onSuccess: () => PageModeMessage.Saved(),
			onFailure: () => PageModeMessage.Failed(),
		}),
		Command.afterRefetch(REDRAWN),
	);

const leave = (attempt: Router.Attempt) => Router.Retry.make({ attempt }).pipe(Command.asNoop);

/** The picture a canvas cell shows: the variant its cell's shape needs. */
const variantOf = (image: ResponsivePanelImage | undefined, tall: boolean) =>
	tall ? (image?.portrait ?? image?.landscape) : (image?.landscape ?? image?.portrait);

/**
 * Page edit mode (docs/v2/ux-proposal.md, "Page edit mode"): one page drawn as readers see it,
 * the only place its layout changes. A picked layout reflows the canvas at once; it reaches
 * the comic only on Save, in one write, and leaving with it unsaved asks first (REQ-594-3).
 */
export const PageModeNoDeps = Html.component({
	name: 'PageMode',
	props: Schema.Struct({
		title: Schema.String,
		comic: ComicSchema,
		/** The page, counted from 1 as its address has it. */
		page: Schema.Number,
	}),
	model: PageModeModel,
	message: PageModeMessage,
}).make({
	init: (): PageModeModel => ({
		draft: null,
		selected: null,
		preview: 'wide',
		moveOpen: false,
		busy: false,
		failed: false,
		leaving: null,
	}),
	update: {
		// Picking the saved layout again leaves nothing to save; pressing the pressed one keeps it.
		PickedLayout: ($, { value: [layout] }) => {
			if (layout === undefined) {
				return $.model;
			}
			const saved = pagesOf($.props.comic)[$.props.page - 1]?.layout;
			return $.evolve({ draft: () => (layout === saved ? null : layout) });
		},
		PickedPreview: ($, { value: [preview] }) =>
			preview === undefined ? $.model : $.evolve({ preview: () => preview }),
		Selected: ($, { value: [panelId] }) =>
			$.evolve({ selected: () => panelId ?? null, moveOpen: false }),
		PressedSave: ($) => {
			const { draft, busy } = $.model;
			return draft === null || busy
				? $.model
				: $.evolve({ busy: true, failed: false }).run(save($.props, draft));
		},
		PressedDiscard: ($) => $.evolve({ draft: () => null, failed: false }),
		// Saved on the way out: the block goes with the draft, so the stopped navigation can run.
		Saved: ($) => {
			const { leaving } = $.model;
			const next = $.evolve({ draft: () => null, busy: false, leaving: () => null });
			return leaving === null ? next : next.run(leave(leaving));
		},
		Failed: ($) => $.evolve({ busy: false, failed: true, leaving: () => null }),
		OpenedMove: ($) => $.evolve({ moveOpen: true }),
		ClosedMove: ($) => $.evolve({ moveOpen: false }),
		PickedMove: ($, { value }) => {
			const closed = $.evolve({ moveOpen: false });
			const to = placeFrom(value);
			const panelId = $.model.selected;
			if (to === undefined || panelId === null || $.model.busy) {
				return closed;
			}
			return closed.evolve({ busy: true, failed: false }).run(
				MovePanel.make({ comicId: $.props.comic.id, panelId, to }).pipe(
					Command.match({
						onSuccess: () => PageModeMessage.Moved(),
						onFailure: () => PageModeMessage.Failed(),
					}),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		Moved: ($) => $.evolve({ busy: false }),
		Leaving: ($, { attempt }) => $.evolve({ leaving: () => attempt }),
		Stayed: ($) => $.evolve({ leaving: () => null }),
		// The navigation runs once the layout is saved; a failed save stays, with its alert.
		SavedAndLeft: ($) => {
			const { draft, busy } = $.model;
			return draft === null || busy
				? $.model
				: $.evolve({ busy: true, failed: false }).run(save($.props, draft));
		},
		DiscardedAndLeft: ($) => {
			const { leaving } = $.model;
			const next = $.evolve({ draft: () => null, leaving: () => null });
			return leaving === null ? next : next.run(leave(leaving));
		},
	},
	// While a layout is unsaved, leaving page mode asks first (docs/v2/ux-proposal.md).
	subscriptions: ({ model }) => [
		model.draft !== null &&
			Router.blocked('page-layout', (attempt) => PageModeMessage.Leaving({ attempt })),
	],
	head: ($) => [Head.title(m.pageModeTitle({ title: $.props.title, number: $.props.page }))],
	view: (h, model) => {
		const { comic, page: number } = h.props;
		const pages = pagesOf(comic);
		const saved = pages[number - 1];
		if (saved === undefined) {
			return h.p.children(m.pageNotFound());
		}
		const shown = model.draft === null ? saved : layoutPage(saved, model.draft);
		const panels = new Map(comic.panels.map((panel, index) => [panel.id, { panel, index }]));
		const phone = model.preview === 'phone';
		const looks = { caption: boxLookOf(comic, 'caption'), speech: boxLookOf(comic, 'speech') };

		const styled = <B extends { readonly attr: (name: 'style', value: string) => B }>(
			box: B,
			style: string | null,
		) => (style === null ? box : box.attr('style', style));

		/** What sits over a panel's picture, as the reader draws it; the inspector reads it out. */
		const boxes = (panel: Panel) =>
			h.span
				.class(styles.boxes)
				.attr('aria-hidden', 'true')
				.children(
					...panel.captions.map((caption) =>
						styled(h.span.class(...looks.caption.classes), looks.caption.style).children(caption),
					),
					h.span.class(styles.spacer),
					...panel.dialogue.map(({ text }) =>
						styled(h.span.class(...looks.speech.classes), looks.speech.style).children(text),
					),
				);

		const picture = (panel: Panel, tall: boolean) => {
			const variant = variantOf(panel.image, tall);
			return variant === undefined
				? h.span.class(styles.emptyFrame).attr('aria-hidden', 'true')
				: StoredImage(h, {
						key: variant.src,
						props: { src: variant.src, alt: '', width: variant.width, height: variant.height },
					});
		};

		const ids = [...shown.slots.filter((id) => id !== null), ...shown.side];

		const canvas = ToggleGroup(h, {
			props: {
				value: model.selected === null ? [] : [model.selected],
				items: ids.map((value) => ({ value })),
			},
			onEmit: ({ value }) => PageModeMessage.Selected({ value }),
			view: (group) => {
				const panelButton = (panelId: string, tall: boolean) => {
					const found = panels.get(panelId);
					if (found === undefined) {
						return null;
					}
					return group
						.item({ element: h.button.class(styles.panel), value: panelId })
						.children(
							picture(found.panel, tall),
							boxes(found.panel),
							h.span.class(styles.panelLabel).children(m.panelNumber({ number: found.index + 1 })),
						);
				};
				return group
					.root(h.div.class(styles.canvas).attr('aria-label', m.pagePanels({ number })))
					.attr('data-preview', model.preview)
					.children(
						h.ol
							.class(styles.grid)
							.attr('data-layout', shown.layout)
							.children(
								shown.slots.map((panelId, slot) =>
									h.li
										.key(panelId ?? `empty-${slot}`)
										.class(styles.cell)
										.attr('data-slot', String(slot))
										.children(
											panelId === null
												? h.span.class(styles.emptySlot).children(m.emptySlot())
												: panelButton(panelId, phone || isTallCell(shown.layout, slot)),
										),
								),
							),
						h.div
							.class(styles.tray)
							.children(
								h.h2.class(styles.trayHeading).children(m.notInComic()),
								h.ol
									.class(styles.trayList)
									.children(
										shown.side.map((panelId) =>
											h.li.key(panelId).class(styles.trayCell).children(panelButton(panelId, true)),
										),
									),
							),
					);
			},
		});

		const layoutPicker = LayoutGroup(h, {
			props: {
				value: layoutsFor(comic).includes(shown.layout) ? [shown.layout] : [],
				items: layoutsFor(comic).map((value) => ({ value })),
			},
			onEmit: ({ value }) => PageModeMessage.PickedLayout({ value }),
			view: (group) =>
				group.root(h.div.class(styles.choices).attr('aria-label', m.layout())).children(
					layoutsFor(comic).map((layout) =>
						group.item({ element: h.button.class(styles.choice), value: layout }).children(
							h.span
								.class(styles.icon)
								.attrs({ 'data-layout': layout, 'aria-hidden': 'true' })
								.children(
									Array.from({ length: PANELS_PER_LAYOUT[layout] }, (_, cell) =>
										h.span.key(String(cell)).class(styles.iconCell),
									),
								),
							LAYOUT_NAMES[layout](),
						),
					),
				),
		});

		const previewPicker = PreviewGroup(h, {
			props: { value: [model.preview], items: PREVIEWS.map(({ value }) => ({ value })) },
			onEmit: ({ value }) => PageModeMessage.PickedPreview({ value }),
			view: (group) =>
				group
					.root(h.div.class(styles.choices).attr('aria-label', m.previewAs()))
					.children(
						PREVIEWS.map(({ value, label }) =>
							group.item({ element: h.button.class(styles.choice), value }).children(label()),
						),
					),
		});

		const selected =
			model.selected === null || !ids.includes(model.selected)
				? undefined
				: panels.get(model.selected);
		const speakerOf = (characterId: string) =>
			comic.characters.find(({ id }) => id === characterId)?.name;

		const heading = (text: string) =>
			h.h2.class(styles.heading).attr('id', 'page-mode-inspector').children(text);

		/** One line of text, with who says it when it is speech. */
		const line = (at: number, text: string, speaker?: string) =>
			h.li
				.key(String(at))
				.children(
					speaker === undefined ? null : h.strong(speaker),
					speaker === undefined ? null : ' ',
					text,
				);

		/** A titled list, or nothing when it has no lines. */
		const lines = (title: string, items: ReadonlyArray<ReturnType<typeof line>>) =>
			items.length === 0
				? []
				: [
						h.h3.class(styles.subheading).children(title),
						h.ul.class(styles.lines).children(...items),
					];

		const shownPanel = (panel: Panel, index: number) => [
			heading(m.panelNumber({ number: index + 1 })),
			...lines(
				m.captions(),
				panel.captions.map((caption, at) => line(at, caption)),
			),
			...lines(
				m.dialogue(),
				panel.dialogue.map(({ characterId, text }, at) => line(at, text, speakerOf(characterId))),
			),
			h.div.class(styles.actions).children(
				h.a
					.class(styles.button)
					.attr('href', AppRoute.Panel.href({ params: { comicId: comic.id, panelId: panel.id } }))
					.children(m.openPanel()),
				moveMenu(h, {
					pages,
					panelId: panel.id,
					number: index + 1,
					open: model.moveOpen,
					classes: {
						root: styles.moveMenu,
						trigger: styles.button,
						positioner: styles.movePositioner,
						popup: styles.movePopup,
						item: styles.moveItem,
					},
					onOpen: () => PageModeMessage.OpenedMove(),
					onClose: () => PageModeMessage.ClosedMove(),
					onPick: (value) => PageModeMessage.PickedMove({ value }),
				}),
			),
		];

		const inspector = h.aside
			.class(styles.inspector)
			.attr('aria-labelledby', 'page-mode-inspector')
			.children(
				...(selected === undefined
					? [heading(m.inspectorPanel()), h.p.children(m.selectPanelHint())]
					: shownPanel(selected.panel, selected.index)),
			);

		const strip = h.nav
			.class(styles.strip)
			.attr('aria-label', m.pageStrip())
			.children(
				h.ol.class(styles.stripList).children(
					pages.map((_, at) =>
						h.li.key(String(at)).children(
							h.a
								.class(styles.stripLink)
								.attr('href', AppRoute.Page.href({ params: { comicId: comic.id, page: at + 1 } }))
								.attrs(at + 1 === number ? { 'aria-current': 'page' } : {})
								.children(m.pageNumber({ number: at + 1 })),
						),
					),
				),
			);

		// The bar's status is always there, so a new unsaved layout is announced.
		const saveBar = h.div
			.class(styles.saveBar)
			.attrs(model.draft === null ? {} : { 'data-unsaved': '' })
			.children(
				h.p
					.class(styles.saveStatus)
					.attr('role', 'status')
					.children(model.draft === null ? '' : m.layoutUnsaved()),
				model.draft === null
					? null
					: h.button
							.class(styles.button)
							.attr('type', 'button')
							.on('click', PageModeMessage.PressedDiscard())
							.children(m.discard()),
				model.draft === null
					? null
					: h.button
							.class(styles.primary)
							.attr('type', 'button')
							.on('click', PageModeMessage.PressedSave())
							.children(m.save()),
				model.failed
					? h.p.class(styles.error).attr('role', 'alert').children(m.layoutNotSaved())
					: null,
			);

		return h.div.class(styles.root).children(
			h.div.class(styles.topBar).children(
				h.a
					.class(styles.button)
					.attr('href', AppRoute.Comic.href({ params: { comicId: comic.id } }))
					.children(m.backToStoryboard()),
				h.h1.class(styles.title).children(m.pageNumber({ number })),
			),
			h.div
				.class(styles.toolbar)
				.children(
					h.div
						.class(styles.tool)
						.children(h.span.class(styles.toolLabel).children(m.layout()), layoutPicker),
					h.div
						.class(styles.tool)
						.children(h.span.class(styles.toolLabel).children(m.previewAs()), previewPicker),
					misfitNote(h, comic, shown.layout, styles.misfit),
				),
			h.div.class(styles.regions).children(strip, canvas, inspector),
			saveBar,
			confirmDialog(h, {
				open: model.leaving !== null,
				title: m.saveLayoutTitle(),
				description: m.saveLayoutDescription({ number }),
				confirm: m.discardLayout(),
				onCancel: () => PageModeMessage.Stayed(),
				onConfirm: PageModeMessage.DiscardedAndLeft(),
				other: { label: m.saveLayout(), onPick: PageModeMessage.SavedAndLeft() },
			}),
		);
	},
});

export const PageMode = PageModeNoDeps.pipe(
	Component.provide(Layer.mergeAll(SetPageLayout.layer, MovePanel.layer)),
);
