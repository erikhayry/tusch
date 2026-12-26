// What the right panel offers for a page (#798): for a selected panel, taking it out of the comic
// or putting it back, and nothing else about its page (#891); for a selected page, its
// own settings (#890): its layout, the panels on it with their places, how full it is, "Add panel
// to this page" and "Delete page". Each change is one domain command, which writes once.
import { Layer, Schema } from 'effect';
import { Command, Component, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Plus } from 'lucide';
import { isEmptyPage, pagesOf, placeOf } from '#lib/features/comics/client/comic-pages.ts';
import {
	MovePanel,
	PutPanelBack,
	SetPageLayout,
} from '#lib/features/pages/client/page-commands.ts';
import { PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { ComicSchema, isPanelsComic, type PageLayout, PageLayoutSchema } from '#lib/types/comic.ts';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { icon } from '../icon/icon';
import { layoutPicker } from './layout-picker';
import { misfitNote } from './page-layouts';
import { pageSummary } from './page-summary';
import styles from './page-tools.module.css';
import kit from '../kit/controls.module.css';

/** The change that wasn't kept, which its alert names. */
const FailedSchema = Schema.Literals(['layout', 'pages']);

const PageToolsModel = Schema.Struct({
	/** A change is being written, so another waits (REQ-032). */
	busy: Schema.Boolean,
	failed: Schema.NullOr(FailedSchema),
	/** "Delete page" is asking first (REQ-593-8). */
	deletingPage: Schema.Boolean,
});
type PageToolsModel = typeof PageToolsModel.Type;

export const PageToolsMessage = UiSchema.TaggedEnum({
	PickedLayout: { page: Schema.Number, layout: Schema.optional(PageLayoutSchema) },
	PressedTakeOut: {},
	PressedPutBack: {},
	/** The change is written and redrawn; focus goes to what replaced the pressed button. */
	Changed: { focus: Schema.NullOr(Schema.Literals(['takeOut', 'putBack'])) },
	Failed: { change: FailedSchema },
	AskedDeletePage: {},
	CancelledDeletePage: {},
	ConfirmedDeletePage: {},
	PressedAddPanel: {},
});

/** "Add panel to this page": the editor opens its add box for the page's first empty place. */
export const PageToolsEvents = UiSchema.TaggedEnum({
	AskedAddPanel: { place: PanelPlaceSchema },
});

/** Changes to the pages are redrawn before focus moves. */
const REDRAWN = '10 seconds';

const TakeOutButton = Html.ref('PageTools.takeOut', 'button');
const PutBackButton = Html.ref('PageTools.putBack', 'button');
const DeletePageButton = Html.ref('PageTools.deletePage', 'button');

const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);

const Navigation = Router.navigable(AppRoute);

const FAILED_WORDS = {
	layout: () => m.layoutNotSaved(),
	pages: () => m.pagesNotSaved(),
} as const;

/** Ends a change: the comic is refetched first, so focus finds what it now shows. */
const ends = (focus: 'takeOut' | 'putBack' | null, change: 'layout' | 'pages') =>
	Command.match({
		onSuccess: () => PageToolsMessage.Changed({ focus }),
		onFailure: () => PageToolsMessage.Failed({ change }),
	});

const Props = Schema.Struct({
	comic: ComicSchema,
	/** The selected panel, whose page the tools change. */
	panelId: Schema.NullOr(Schema.String),
	/** The selected page, counted from 1, when no panel is selected. */
	page: Schema.NullOr(Schema.Number),
});

/** The selected panel's place on the pages, if it is on any. */
/** How many places a page has left. */
const emptyPlacesText = (empty: number) => {
	if (empty === 0) {
		return m.everyPlaceFilled();
	}
	return empty === 1 ? m.emptyPlacesOne() : m.emptyPlaces({ count: empty });
};

const placeOfPanel = (props: typeof Props.Type) =>
	props.panelId === null ? undefined : placeOf(pagesOf(props.comic), props.panelId);

export const PageToolsNoDeps = Html.component({
	name: 'PageTools',
	props: Props,
	model: PageToolsModel,
	message: PageToolsMessage,
	events: PageToolsEvents,
}).make({
	init: (): PageToolsModel => ({ busy: false, failed: null, deletingPage: false }),
	update: {
		// Pressing the pressed layout emits none, and a page keeps its own.
		PickedLayout: ($, { page, layout }) => {
			const current = pagesOf($.props.comic)[page]?.layout;
			if (layout === undefined || layout === current || $.model.busy) {
				return $.model;
			}
			return $.evolve({ busy: true, failed: () => null }).run(
				SetPageLayout.make({ comicId: $.props.comic.id, page, layout }).pipe(
					ends(null, 'layout'),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		// Out of the comic, the panel waits in its own page's tray, so putting it back finds it.
		PressedTakeOut: ($) => {
			const { comic, panelId } = $.props;
			const place = placeOfPanel($.props);
			if (panelId === null || place === undefined || place.slot === null || $.model.busy) {
				return $.model;
			}
			return $.evolve({ busy: true, failed: () => null }).run(
				MovePanel.make({
					comicId: comic.id,
					panelId,
					move: { _tag: 'Place', to: { page: place.page, slot: null } },
				}).pipe(ends('putBack', 'pages'), Command.afterRefetch(REDRAWN)),
			);
		},
		PressedPutBack: ($) => {
			const { comic, panelId } = $.props;
			const place = placeOfPanel($.props);
			if (panelId === null || place?.slot !== null || $.model.busy) {
				return $.model;
			}
			return $.evolve({ busy: true, failed: () => null }).run(
				PutPanelBack.make({ comicId: comic.id, panelId }).pipe(
					ends('takeOut', 'pages'),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		// The pressed button is gone: focus goes to the one that replaced it.
		Changed: ($, { focus }) => {
			const done = $.evolve({ busy: false });
			if (focus === null) {
				return done;
			}
			return done.run(focusOn(focus === 'takeOut' ? TakeOutButton : PutBackButton));
		},
		Failed: ($, { change }) => $.evolve({ busy: false, failed: () => change }),
		// Only an empty page goes, so no panel is lost with it (REQ-593-8).
		AskedDeletePage: ($) => {
			const { page } = $.props;
			const target = page === null ? undefined : pagesOf($.props.comic)[page - 1];
			return target === undefined || !isEmptyPage(target) || $.model.busy
				? $.model
				: $.evolve({ deletingPage: true });
		},
		CancelledDeletePage: ($) => $.evolve({ deletingPage: false }).run(focusOn(DeletePageButton)),
		/**
		 * The comic's address goes first, and the storyboard deletes the page there and moves
		 * focus to "Add page" (REQ-721-1). Deleting here first would leave
		 * this address naming a page that is gone.
		 */
		ConfirmedDeletePage: ($) => {
			const { comic, page } = $.props;
			if (!$.model.deletingPage || page === null) {
				return $.model;
			}
			return $.evolve({ deletingPage: false }).run(
				Navigation.Comic.push({ params: { comicId: comic.id }, search: { deletePage: page } }).pipe(
					Command.asNoop,
				),
			);
		},
		// The new panel fills the page's first empty place (#890); the editor holds the add box.
		PressedAddPanel: ($) => {
			const { comic, page } = $.props;
			const slot = page === null ? null : (pageSummary(comic, page - 1)?.firstEmpty ?? null);
			return page === null || slot === null
				? $.model
				: $.emit(PageToolsEvents.AskedAddPanel({ place: { page: page - 1, slot } }));
		},
	},
	view: (h, model) => {
		const { comic, panelId, page: selectedPage } = h.props;
		const pages = pagesOf(comic);
		const place = placeOfPanel(h.props);
		const failure =
			model.failed === null
				? null
				: h.p.class(styles.error).attr('role', 'alert').children(FAILED_WORDS[model.failed]());

		// A panel out of the comic: readers never see it, and it can go back (#798).
		if (panelId !== null && place?.slot === null) {
			return h.div
				.class(styles.root)
				.children(
					h.p.class(styles.note).children(m.notInComicNote()),
					h.button
						.class(kit.button)
						.ref(PutBackButton)
						.attr('type', 'button')
						.on('click', PageToolsMessage.PressedPutBack())
						.children(m.putBackInComic()),
					failure,
				);
		}

		const at = place?.page ?? (selectedPage === null ? undefined : selectedPage - 1);
		const shown = at === undefined ? undefined : pages[at];
		if (at === undefined || shown === undefined) {
			return h.div.class(styles.root);
		}
		const number = at + 1;
		// A Panels comic has no layouts: arranging panels on pages needs Pages (#896).
		const layout = isPanelsComic(comic)
			? null
			: h.div.class(styles.layout).children(
					h.span.class(styles.label).children(m.pageLayoutOf({ number })),
					layoutPicker(h, {
						key: `layout-${number}`,
						comic,
						layout: shown.layout,
						label: m.pageLayoutOf({ number }),
						onPick: (layout: PageLayout | undefined) =>
							PageToolsMessage.PickedLayout({ page: at, layout }),
					}),
					h.p.class(styles.help).children(m.layoutAppliesNote()),
					misfitNote(h, comic, shown.layout, styles.misfit),
				);

		// A panel's settings hold only the panel: its page's layout is in the page's own (#891).
		if (panelId !== null) {
			return h.div
				.class(styles.root)
				.children(
					h.button
						.class(kit.button)
						.ref(TakeOutButton)
						.attrs({ type: 'button', 'aria-describedby': 'page-tools-take-out-note' })
						.on('click', PageToolsMessage.PressedTakeOut())
						.children(m.takeOutOfComic()),
					h.p.class(styles.help).attr('id', 'page-tools-take-out-note').children(m.takeOutNote()),
					failure,
				);
		}

		const summary = pageSummary(comic, at);
		const empty = summary?.empty ?? 0;
		const reasonId = `page-tools-delete-reason-${number}`;
		const panelsId = `page-tools-panels-${number}`;
		return h.div.class(styles.root).children(
			layout,
			// The panels on the page, each with its place; choosing one opens its settings (#890).
			h.div.class(styles.layout, styles.wide).children(
				h.span.class(styles.label).attr('id', panelsId).children(m.panelsOnPage()),
				summary === null || summary.panels.length === 0
					? null
					: h.ul
							.class(styles.panels)
							.attr('aria-labelledby', panelsId)
							.children(
								summary.panels.map(({ panel, number: panelNumber, place }) =>
									h.li
										.key(panel.id)
										.class(styles.panelRow)
										.children(
											h.a
												.attr(
													'href',
													AppRoute.Panel.href({
														params: { comicId: comic.id, panelId: panel.id },
													}),
												)
												.children(
													panelNumber === null
														? panel.editorialTitle.trim() || m.notInComic()
														: m.panelNumber({ number: panelNumber }),
												),
											h.span.class(styles.place).children(m.placeOnPage({ number: place })),
										),
								),
							),
				h.p.class(styles.help).children(emptyPlacesText(empty)),
				empty === 0
					? null
					: h.button
							.class(kit.button)
							.attr('type', 'button')
							.on('click', PageToolsMessage.PressedAddPanel())
							.children(icon(h, Plus), m.addPanelToPage()),
			),
			// Only an empty page can go, so no panel is lost with it (REQ-593-8), and a page that
			// can't says why (REQ-798-7).
			h.button
				.class(kit.button)
				.ref(DeletePageButton)
				.attrs({
					type: 'button',
					'aria-label': m.deletePageNumber({ number }),
					...(isEmptyPage(shown) ? {} : { 'aria-describedby': reasonId }),
				})
				.disabled(!isEmptyPage(shown))
				.on('click', PageToolsMessage.AskedDeletePage())
				.children(m.deletePage()),
			isEmptyPage(shown)
				? null
				: h.p.class(styles.help).attr('id', reasonId).children(m.onlyEmptyPageDeleted()),
			failure,
			confirmDialog(h, {
				open: model.deletingPage,
				title: m.deletePageTitle({ number }),
				description: m.deletePageDescription(),
				confirm: m.deletePage(),
				onCancel: () => PageToolsMessage.CancelledDeletePage(),
				onConfirm: PageToolsMessage.ConfirmedDeletePage(),
			}),
		);
	},
});

export const PageTools = PageToolsNoDeps.pipe(
	Component.provide(Layer.mergeAll(SetPageLayout.layer, MovePanel.layer, PutPanelBack.layer)),
);
