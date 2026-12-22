import { Effect, Layer, Schema, Stream } from 'effect';
import { Command, Component, Router, Subscription, UiSchema } from 'effect/ui';
import { Html, HtmlCommand, HtmlSubscription } from 'effect/ui/html';
import { Popover } from 'effect/ui/kit';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { isEmptyPage, pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { AddPage, DeletePage, MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { type PanelPlace, PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { AddWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import { PanelTextSchema } from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import {
	COVER_ID,
	type Comic,
	type ComicPage,
	ComicSchema,
	isPanelsComic,
} from '#lib/types/comic.ts';
import { ActivityCard } from '../activity-card/activity-card';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { PreferencesNoDeps } from '../preferences/preferences';
import { StoredImage } from '../stored-image/stored-image';
import { ScrollIntoView } from './scroll-into-view';
import { addPanelActivity } from './add-panel-activity';
import { moveFrom, moveMenu, moveOf } from './move-menu';
import { panelsNeedingImage } from './needs-image';
import { LAYOUT_NAMES, misfitNote } from './page-layouts';
import {
	ADD_BUTTON_ID,
	canvasAnchorId,
	canvasPageId,
	hrefOf,
	type Selection,
	SelectionSchema,
	shownVariant,
} from './selection';
import styles from './workspace.module.css';
import kit from '../kit/controls.module.css';

/** Asks the storyboard to focus a thumbnail; `seq` makes each ask new (REQ-225-4). */
export const StoryboardFocusSchema = Schema.Struct({ target: Schema.String, seq: Schema.Number });

/**
 * The bottom bar's "Add panel": open the add popup at `index`, once per `seq` (#795). From an
 * empty slot on the canvas, `place` is that slot, which the new panel fills (#799).
 */
export const StoryboardAddSchema = Schema.Struct({
	index: Schema.Number,
	seq: Schema.Number,
	place: Schema.optional(PanelPlaceSchema),
});

/** A new panel being written at `index`: running, or failed with why. */
const RequestSchema = Schema.Struct({
	index: Schema.Number,
	place: Schema.optional(PanelPlaceSchema),
	instruction: Schema.String,
	failure: Schema.NullOr(
		Schema.Struct({ reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) }),
	),
});

const StoryboardModel = Schema.Struct({
	/**
	 * The add-panel popup, open for the place a panel goes, with what is typed: an instruction
	 * for the AI, or in a written comic the scene, which can't be empty (REQ-524-3).
	 */
	adding: Schema.NullOr(
		Schema.Struct({
			index: Schema.Number,
			place: Schema.optional(PanelPlaceSchema),
			instruction: Schema.String,
			empty: Schema.Boolean,
		}),
	),
	request: Schema.NullOr(RequestSchema),
	/** Counts requests, so each card starts its clock at 0:00. */
	runs: Schema.Number,
	/** The panel whose Move menu is open. */
	moveFor: Schema.NullOr(Schema.String),
	/** The page "Delete page" asks about. */
	deletingPage: Schema.NullOr(Schema.Number),
	/** A page change is being written, so another waits (REQ-032). */
	pagesBusy: Schema.Boolean,
	/** The last page change wasn't saved. */
	pagesFailed: Schema.Boolean,
	/** The window is wide enough to drag in: the 48em breakpoint (REQ-713-7). */
	wide: Schema.Boolean,
	/** A press on a thumbnail, which is a drag once the pointer has moved (REQ-713). */
	drag: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			x: Schema.Number,
			y: Schema.Number,
			moved: Schema.Boolean,
			/** The slot or tray the pointer is over, where a drop would put the panel. */
			over: Schema.NullOr(PanelPlaceSchema),
		}),
	),
});
type StoryboardModel = typeof StoryboardModel.Type;

export const StoryboardMessage = UiSchema.TaggedEnum({
	OpenedAdd: { index: Schema.Number, place: Schema.optional(PanelPlaceSchema) },
	ClosedAdd: {},
	ChangedInstruction: { text: Schema.String },
	SubmittedAdd: {},
	Added: { panelId: Schema.String },
	FailedWritten: {},
	Failed: { reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) },
	Cancelled: {},
	TriedAgain: {},
	ClosedFailure: {},
	AskedFocus: { target: Schema.String },
	OpenedMove: { panelId: Schema.String },
	ClosedMove: {},
	PickedMove: { panelId: Schema.String, value: Schema.String },
	Moved: { panelId: Schema.String },
	PressedAddPage: {},
	AskedDeletePage: { page: Schema.Number },
	CancelledDeletePage: {},
	ConfirmedDeletePage: {},
	ChangedPages: {},
	FailedPages: {},
	ArrivedToDelete: { page: Schema.Number },
	ChangedWide: { wide: Schema.Boolean },
	PressedThumb: { panelId: Schema.String, x: Schema.Number, y: Schema.Number },
	MovedPointer: { x: Schema.Number, y: Schema.Number },
	EnteredPlace: { place: PanelPlaceSchema },
	LeftPlace: { place: PanelPlaceSchema },
	ReleasedPointer: {},
	CancelledPointer: {},
});
type StoryboardMessage = typeof StoryboardMessage.Type;

const thumbRef = (target: string) => Html.ref(`Storyboard.thumb-${target}`, 'a');

/** Back on the bottom bar's "Add panel", which the workspace draws (#805). */
export const FocusAddButton = Command.make('Storyboard.focusAdd', {}, () =>
	Effect.sync(() => {
		document.getElementById(ADD_BUTTON_ID)?.focus();
		return Component.noop;
	}),
);

/**
 * Where the add box opens beside on the canvas (#805): the page of the panel the new one goes
 * after, the page of the slot it fills, or the cover when it goes first.
 */
const addAnchor = (comic: Comic, index: number, place: PanelPlace | undefined) => {
	if (place) {
		return canvasPageId(place.page + 1);
	}
	const before = comic.panels[index - 1];
	if (before) {
		return canvasAnchorId(comic, before.id);
	}
	return comic.layout === 'strip' || comic.panels.length === 0
		? null
		: canvasAnchorId(comic, COVER_ID);
};

const InstructionField = Html.ref('Storyboard.instruction', 'textarea');
const AddPageButton = Html.ref('Storyboard.addPage', 'button');
const deletePageRef = (page: number) => Html.ref(`Storyboard.deletePage-${page}`, 'button');

/** How a page change ends: a move answers with the panel it moved, for focus to follow. */
const pageEnds = (panelId: string | null) =>
	Command.match({
		onSuccess: () =>
			panelId === null ? StoryboardMessage.ChangedPages() : StoryboardMessage.Moved({ panelId }),
		onFailure: () => StoryboardMessage.FailedPages(),
	});

const Navigation = Router.navigable(AppRoute);

/** The breakpoint a drag needs, the same as the workspace's (styling.md, "Layout"). */
const WIDE = '(min-width: 48em)';
/** How far a press travels before it is a drag, in CSS pixels; short of it, a click (REQ-713). */
const DRAG_THRESHOLD = 6;

const samePlace = (a: PanelPlace, b: PanelPlace) => a.page === b.page && a.slot === b.slot;

/** After the refetch, so the pages are redrawn before focus moves. */
const REDRAWN = '10 seconds';

const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);

/** The add button's name: the empty comic's only one is plain "Add panel" (REQ-445-7). */
const addLabel = (comic: Comic, index: number) =>
	comic.panels.length === 0
		? m.addPanel()
		: index === 0
			? m.addPanelBefore({ number: 1 })
			: m.addPanelAfter({ number: index });

const running = (model: StoryboardModel) =>
	model.request !== null && model.request.failure === null;

/** The request, with how it ends as this component's messages. */
const requestPanel = (
	comicId: string,
	{
		index,
		place,
		instruction,
	}: { index: number; place?: PanelPlace | undefined; instruction: string },
) =>
	CreatePanel.make({ comicId, index, instruction, ...(place ? { place } : {}) }).pipe(
		Command.match({
			onSuccess: ({ panelId }) => StoryboardMessage.Added({ panelId }),
			onFailure: ({ reason, details }) => StoryboardMessage.Failed({ reason, details }),
		}),
		// The new panel is in the comic before the card goes, so focus can move to it.
		Command.afterRefetch('10 seconds'),
	);

/**
 * The storyboard (docs/v2/ux-proposal.md, "Storyboard (left)"): the cover, then every panel in
 * reading order, with an add button before the first and after each (REQ-021, REQ-323-2). A new
 * panel is written by the AI where it goes, with the activity card in its place (REQ-445).
 */
export const StoryboardNoDeps = Html.component({
	name: 'Storyboard',
	props: Schema.Struct({
		comic: ComicSchema,
		selection: SelectionSchema,
		/** The panel whose image is being drawn, marked here (REQ-301-4). */
		drawing: Schema.NullOr(Schema.String),
		focus: Schema.NullOr(StoryboardFocusSchema),
		add: Schema.NullOr(StoryboardAddSchema),
		/** A page the page tools asked to delete, counted from 1 (#721, #798). */
		deletePage: Schema.NullOr(Schema.Number),
	}),
	model: StoryboardModel,
	message: StoryboardMessage,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	onPropsChange: (props, previous) =>
		props.add !== null && props.add.seq !== previous.add?.seq
			? StoryboardMessage.OpenedAdd({
					index: props.add.index,
					...(props.add.place ? { place: props.add.place } : {}),
				})
			: props.focus !== null && props.focus.seq !== previous.focus?.seq
				? StoryboardMessage.AskedFocus({ target: props.focus.target })
				: undefined,
	// "Add panel" from the Cast tab draws the storyboard anew, already asked to add (#805).
	init: ($): StoryboardModel => ({
		adding:
			$.props.add === null
				? null
				: {
						index: $.props.add.index,
						...($.props.add.place ? { place: $.props.add.place } : {}),
						instruction: '',
						empty: false,
					},
		request: null,
		runs: 0,
		moveFor: null,
		deletingPage: null,
		pagesBusy: false,
		pagesFailed: false,
		wide: false,
		drag: null,
	}),
	update: {
		// One new panel at a time: while one is written, the buttons open nothing (REQ-032).
		OpenedAdd: ($, { index, place }) =>
			running($.model)
				? $.model
				: $.evolve({
						adding: () => ({ index, ...(place ? { place } : {}), instruction: '', empty: false }),
					}),
		ClosedAdd: ($) => $.evolve({ adding: () => null }),
		ChangedInstruction: ($, { text }) =>
			$.evolve({ adding: (adding) => adding && { ...adding, instruction: text, empty: false } }),
		SubmittedAdd: ($) => {
			const { adding } = $.model;
			if (adding === null || running($.model) || $.model.pagesBusy) {
				return $.model;
			}
			// A written comic's panel is the scene the user wrote, added at once (REQ-524-2).
			if ($.props.comic.written) {
				const scene = Schema.decodeUnknownOption(PanelTextSchema)(adding.instruction);
				return scene._tag === 'None'
					? $.evolve({ adding: () => ({ ...adding, empty: true }) })
					: $.evolve({ adding: () => null, pagesBusy: true, pagesFailed: false }).run(
							AddWrittenPanel.make({
								comicId: $.props.comic.id,
								index: adding.index,
								scene: scene.value,
								...(adding.place ? { place: adding.place } : {}),
							}).pipe(
								Command.match({
									onSuccess: (panelId) => StoryboardMessage.Added({ panelId }),
									onFailure: () => StoryboardMessage.FailedWritten(),
								}),
								Command.afterRefetch(REDRAWN),
							),
						);
			}
			return $.evolve({
				adding: () => null,
				request: () => ({
					index: adding.index,
					...(adding.place ? { place: adding.place } : {}),
					instruction: adding.instruction,
					failure: null,
				}),
				runs: (n) => n + 1,
			}).run(requestPanel($.props.comic.id, adding));
		},
		// After an AI request, focus goes to the result: the new panel's thumbnail. The new panel
		// is selected too, so the canvas and the right panel show it (#805).
		Added: ($, { panelId }) =>
			$.evolve({ request: () => null, pagesBusy: false }).run(
				Navigation.Panel.push({ params: { comicId: $.props.comic.id, panelId } }).pipe(
					Command.asNoop,
				),
				focusOn(thumbRef(panelId)),
			),
		FailedWritten: ($) => $.evolve({ pagesBusy: false, pagesFailed: true }),
		Failed: ($, { reason, details }) =>
			$.evolve({ request: (request) => request && { ...request, failure: { reason, details } } }),
		Cancelled: ($) =>
			$.evolve({ request: () => null }).run(
				Command.interrupt(CreatePanel),
				FocusAddButton.make({}),
			),
		TriedAgain: ($) => {
			const { request } = $.model;
			if (request === null || running($.model)) {
				return $.model;
			}
			return $.evolve({ request: () => ({ ...request, failure: null }), runs: (n) => n + 1 }).run(
				requestPanel($.props.comic.id, request),
			);
		},
		// The popup opens again with what was asked (REQ-449-3).
		ClosedFailure: ($) => {
			const { request } = $.model;
			return request === null
				? $.model
				: $.evolve({
						request: () => null,
						adding: () => ({
							index: request.index,
							...(request.place ? { place: request.place } : {}),
							instruction: request.instruction,
							empty: false,
						}),
					});
		},
		AskedFocus: ($, { target }) => $.run(focusOn(thumbRef(target))),
		OpenedMove: ($, { panelId }) => $.evolve({ moveFor: () => panelId }),
		ClosedMove: ($) => $.evolve({ moveFor: () => null }),
		PickedMove: ($, { panelId, value }) => {
			const closed = $.evolve({ moveFor: () => null });
			const move = moveFrom(value);
			if (move === undefined || $.model.pagesBusy) {
				return closed;
			}
			return closed
				.evolve({ pagesBusy: true, pagesFailed: false })
				.run(
					MovePanel.make({ comicId: $.props.comic.id, panelId, move }).pipe(
						pageEnds(panelId),
						Command.afterRefetch(REDRAWN),
					),
				);
		},
		// Focus follows the moved panel to its new place.
		Moved: ($, { panelId }) => $.evolve({ pagesBusy: false }).run(focusOn(thumbRef(panelId))),
		PressedAddPage: ($) =>
			$.model.pagesBusy
				? $.model
				: $.evolve({ pagesBusy: true, pagesFailed: false }).run(
						AddPage.make({ comicId: $.props.comic.id }).pipe(
							pageEnds(null),
							Command.afterRefetch(REDRAWN),
						),
					),
		AskedDeletePage: ($, { page }) => $.evolve({ deletingPage: () => page }),
		CancelledDeletePage: ($) => {
			const page = $.model.deletingPage;
			const closed = $.evolve({ deletingPage: () => null });
			return page === null ? closed : closed.run(focusOn(deletePageRef(page)));
		},
		ConfirmedDeletePage: ($) => {
			const page = $.model.deletingPage;
			if (page === null || $.model.pagesBusy) {
				return $.model;
			}
			return $.evolve({ pagesBusy: true, pagesFailed: false }).run(
				DeletePage.make({ comicId: $.props.comic.id, page }).pipe(
					pageEnds(null),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		// The page's own button is gone: focus goes to Add page, at the end of the pages.
		ChangedPages: ($) => {
			const deleted = $.model.deletingPage !== null;
			const next = $.evolve({ pagesBusy: false, deletingPage: () => null });
			return deleted ? next.run(focusOn(AddPageButton)) : next;
		},
		FailedPages: ($) => $.evolve({ pagesBusy: false, pagesFailed: true, deletingPage: () => null }),
		// A drag is for wide screens only (REQ-713-7): leaving that size ends one under way.
		ChangedWide: ($, { wide }) =>
			$.evolve({ wide: () => wide, drag: () => (wide ? $.model.drag : null) }),
		// The press waits for the pointer to move: a click on the thumbnail stays a click.
		PressedThumb: ($, { panelId, x, y }) =>
			$.model.wide && !$.model.pagesBusy
				? $.evolve({ drag: () => ({ panelId, x, y, moved: false, over: null }) })
				: $.model,
		MovedPointer: ($, { x, y }) => {
			const { drag } = $.model;
			if (drag === null || Math.hypot(x - drag.x, y - drag.y) < DRAG_THRESHOLD) {
				return $.model;
			}
			return $.evolve({ drag: (current) => current && { ...current, moved: true } });
		},
		// A slot or tray the panel is already in is no drop target: moving it there changes nothing.
		EnteredPlace: ($, { place }) => {
			const { drag } = $.model;
			if (drag === null || !drag.moved) {
				return $.model;
			}
			const over = moveOf($.props.comic, drag.panelId, place) === undefined ? null : place;
			return $.evolve({ drag: (current) => current && { ...current, over } });
		},
		LeftPlace: ($, { place }) => {
			const { drag } = $.model;
			if (drag === null || drag.over === null || !samePlace(drag.over, place)) {
				return $.model;
			}
			return $.evolve({ drag: (current) => current && { ...current, over: null } });
		},
		// A drop outside every slot and tray (or a press that never moved) changes nothing. A drop
		// runs the same MovePanel as "Move to…", with the same guard (REQ-593-3).
		ReleasedPointer: ($) => {
			const { drag } = $.model;
			const ended = $.evolve({ drag: () => null });
			const move = drag?.over ? moveOf($.props.comic, drag.panelId, drag.over) : undefined;
			if (drag === null || move === undefined || $.model.pagesBusy) {
				return ended;
			}
			return ended
				.evolve({ pagesBusy: true, pagesFailed: false })
				.run(
					MovePanel.make({ comicId: $.props.comic.id, panelId: drag.panelId, move }).pipe(
						pageEnds(drag.panelId),
						Command.afterRefetch(REDRAWN),
					),
				);
		},
		CancelledPointer: ($) => $.evolve({ drag: () => null }),
		// The page tools' Delete page, asked and confirmed there: the address loses its value at once,
		// so a reload deletes nothing more, and only an empty page goes (REQ-593-8).
		ArrivedToDelete: ($, { page }) => {
			const { comic } = $.props;
			const cleared = Navigation.Comic.replace({ params: { comicId: comic.id } }).pipe(
				Command.asNoop,
			);
			const at = page - 1;
			const target = pagesOf(comic)[at];
			if (target === undefined || !isEmptyPage(target) || $.model.pagesBusy) {
				return $.run(cleared);
			}
			return $.evolve({ pagesBusy: true, pagesFailed: false, deletingPage: () => at }).run(
				cleared,
				DeletePage.make({ comicId: comic.id, page: at }).pipe(
					pageEnds(null),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
	},
	subscriptions: ({ props, model }) => [
		props.deletePage !== null &&
			Subscription.make(
				'delete-page',
				Stream.make(StoryboardMessage.ArrivedToDelete({ page: props.deletePage })),
			),
		HtmlSubscription.onMediaQuery(WIDE, (wide) => StoryboardMessage.ChangedWide({ wide })),
		// A drag ends wherever the pointer is released, so the listeners run only while one is held.
		model.drag !== null &&
			HtmlSubscription.onDocument('pointerup', () => StoryboardMessage.ReleasedPointer()),
		model.drag !== null &&
			HtmlSubscription.onDocument('pointercancel', () => StoryboardMessage.CancelledPointer()),
	],
	view: (h, model) => {
		const { comic, selection, drawing } = h.props;
		const link = (target: Selection, key: string, current: boolean) =>
			(current ? h.a.onMount(ScrollIntoView()) : h.a)
				.class(styles.slot)
				.ref(thumbRef(key))
				.attr('href', hrefOf(comic.id, target))
				.attrs(current ? { 'aria-current': 'page' } : {});

		const thumbnail = (image: Comic['cover'], label: string) => {
			const shown = shownVariant(image);
			return shown && image
				? StoredImage(h, {
						key: shown.src,
						props: { src: shown.src, alt: '', width: shown.width, height: shown.height },
					})
				: h.span.class(styles.emptyThumb).attr('aria-hidden', 'true').children(label);
		};

		const card = (index: number) =>
			model.request?.index === index
				? h.li
						.key(`adding-${model.runs}`)
						.class(styles.addingSlot)
						.children(
							ActivityCard(h, {
								key: `add-panel-${model.runs}-${model.request.failure ? 'failed' : 'running'}`,
								props: { activity: addPanelActivity(model.request.failure) },
								onEmit: {
									Cancelled: () => StoryboardMessage.Cancelled(),
									TriedAgain: () => StoryboardMessage.TriedAgain(),
									Closed: () => StoryboardMessage.ClosedFailure(),
								},
							}),
						)
				: null;

		const adding = model.adding;
		const anchor = adding && model.wide ? addAnchor(comic, adding.index, adding.place) : null;
		// The add box opens over the bottom bar's "Add panel", beside the page the new panel goes
		// on, like the Redraw box (#805).
		return Popover(h, {
			props: {
				open: adding !== null,
				id: 'add-panel-box',
				triggerId: adding === null ? null : ADD_BUTTON_ID,
				// Closed by its submit, focus is the request's: the card's "Try again" or the new
				// panel. Handing it back to the trigger could land after them (REQ-449-3, REQ-375-2).
				finalFocus: model.request === null && !model.pagesBusy,
				side: 'inline-end',
				align: 'start',
				sideOffset: 16,
				sticky: true,
				positionMethod: 'fixed',
				...(anchor ? { anchor } : {}),
			},
			onEmit: {
				RequestedOpen: () => undefined,
				// Focus leaving doesn't close it, as with the Redraw box: Escape, Cancel or a press
				// outside does.
				RequestedClose: ({ reason }) =>
					reason === 'focus-out' ? undefined : StoryboardMessage.ClosedAdd(),
				Settled: () => undefined,
			},
			view: (parts) => {
				// The pages (REQ-594-1): each a grid in its layout's shape, then its "Not in comic" tray.
				const pages = pagesOf(comic);
				const numbers = new Map(comic.panels.map((panel, index) => [panel.id, index + 1]));
				const panelsById = new Map(comic.panels.map((panel) => [panel.id, panel]));
				const needImage = new Set(panelsNeedingImage(comic).map(({ panel }) => panel.id));
				const moveClasses = {
					root: styles.moveMenu,
					trigger: kit.button,
					positioner: styles.movePositioner,
					popup: kit.popup,
					item: kit.item,
				};

				// A drag over a slot or tray outlines it and says "Drop here" (REQ-713). The
				// handlers send only while a drag has moved, so hovering stays out of the log.
				const overPlace = (place: PanelPlace) => {
					const over = model.drag?.over;
					return over !== null && over !== undefined && samePlace(over, place);
				};
				const dropAttrs = (place: PanelPlace) =>
					overPlace(place) ? { 'data-drop-target': '' } : {};
				const dropLabel = (place: PanelPlace) =>
					overPlace(place) ? h.span.class(styles.dropHere).children(m.dropHere()) : null;
				const enteredPlace = (place: PanelPlace) =>
					model.drag?.moved ? StoryboardMessage.EnteredPlace({ place }) : undefined;
				const leftPlace = (place: PanelPlace) =>
					model.drag?.moved ? StoryboardMessage.LeftPlace({ place }) : undefined;

				/** A panel's thumbnail with its Move menu, and the add button after it. */
				const panelView = (panelId: string) => {
					const panel = panelsById.get(panelId);
					const number = numbers.get(panelId);
					if (panel === undefined || number === undefined) {
						return [];
					}
					return [
						link(
							{ _tag: 'Panel', panelId },
							panelId,
							selection._tag === 'Panel' && selection.panelId === panelId,
						)
							// Pointer drags are mouse and pen only (touch scrolls), and the browser's own
							// drag of a link or image would cancel the pointer's (REQ-713).
							.on('pointerdown', ({ button, pointerType, x, y }) =>
								button === 0 && pointerType !== 'touch'
									? StoryboardMessage.PressedThumb({ panelId, x, y })
									: undefined,
							)
							.on('dragstart', () => undefined, { preventDefault: 'always' })
							.attr('draggable', 'false')
							.children(
								thumbnail(panel.image, String(number)),
								h.span.class(styles.slotLabel).children(m.panelNumber({ number })),
								h.span.class(styles.slotTitle).children(panel.editorialTitle),
								drawing === panelId ? h.span.class(styles.badge).children(m.drawingNow()) : null,
								// A strip's panel whose image couldn't be made (REQ-583-4).
								drawing !== panelId && needImage.has(panelId)
									? h.span
											.class(styles.badge)
											.children(h.span.attr('aria-hidden', 'true').children('⚠ '), m.needsImage())
									: null,
							),
						moveMenu(h, {
							comic,
							panelId,
							number,
							open: model.moveFor === panelId,
							classes: moveClasses,
							onOpen: () => StoryboardMessage.OpenedMove({ panelId }),
							onClose: () => StoryboardMessage.ClosedMove(),
							onPick: (value) => StoryboardMessage.PickedMove({ panelId, value }),
						}),
						card(number) === null ? null : h.ul.class(styles.cellAdd).children(card(number)),
					];
				};

				const pageView = (page: ComicPage, at: number) => {
					const number = at + 1;
					const empty = isEmptyPage(page);
					const trayPlace: PanelPlace = { page: at, slot: null };
					return h.li
						.key(`page-${at}`)
						.class(styles.page)
						.attrs({ 'aria-labelledby': `storyboard-page-${number}`, 'data-page': String(number) })
						.children(
							// The page's address, which selects it on the canvas; on a phone, the Pages list
							// closes and the page comes into view (#810).
							h.h3
								.class(styles.pageHeading)
								.attr('id', `storyboard-page-${number}`)
								.children(
									h.a
										.attr(
											'href',
											AppRoute.Page.href({ params: { comicId: comic.id, page: number } }),
										)
										.children(m.pageNumber({ number })),
								),
							h.p
								.class(styles.pageLayout)
								.children(m.pageLayout({ layout: LAYOUT_NAMES[page.layout]() })),
							misfitNote(h, comic, page.layout, styles.misfit),
							h.ol
								.class(styles.pageGrid)
								.attrs({ 'data-layout': page.layout, 'aria-label': m.pageSlots({ number }) })
								.children(
									page.slots.map((panelId, slot) => {
										const place = { page: at, slot };
										return h.li
											.key(panelId ?? `empty-${slot}`)
											.class(styles.cell)
											.attrs(dropAttrs(place))
											.on('pointerenter', () => enteredPlace(place))
											.on('pointerleave', () => leftPlace(place))
											.children(
												panelId === null
													? h.span.class(styles.emptyCell).children(m.emptySlot())
													: panelView(panelId),
												dropLabel(place),
											);
									}),
								),
							h.div
								.class(styles.tray)
								.attrs({
									role: 'group',
									'aria-label': m.pageTray({ number }),
									...dropAttrs(trayPlace),
								})
								.on('pointerenter', () => enteredPlace(trayPlace))
								.on('pointerleave', () => leftPlace(trayPlace))
								.children(
									h.h4
										.class(styles.trayHeading)
										.attr('aria-hidden', 'true')
										.children(m.notInComic()),
									h.ol
										.class(styles.trayList)
										.children(
											page.side.map((panelId) =>
												h.li.key(panelId).class(styles.cell).children(panelView(panelId)),
											),
										),
									dropLabel(trayPlace),
								),
							// Only an empty page can go, so no panel is lost with it (REQ-593-8).
							h.button
								.class(kit.button)
								.ref(deletePageRef(at))
								.attrs({ type: 'button', 'aria-label': m.deletePageNumber({ number }) })
								.disabled(!empty)
								.on('click', StoryboardMessage.AskedDeletePage({ page: at }))
								.children(m.deletePage()),
						);
				};

				/**
				 * A Panels comic's list (#896): its panels in reading order, then those out of the
				 * comic, with no pages. A drop on a panel puts the dragged one in its place in the
				 * order; on "Not in comic", in its own page's tray.
				 */
				const panelsList = () => {
					const inComic = pages.flatMap((page, at) =>
						page.slots.flatMap((panelId, slot) =>
							panelId === null ? [] : [{ panelId, place: { page: at, slot } }],
						),
					);
					const out = pages.flatMap(({ side }) => side);
					const outPlace: PanelPlace = { page: 0, slot: null };
					return [
						h.ol.class(styles.panelList).children(
							inComic.map(({ panelId, place }) =>
								h.li
									.key(panelId)
									.class(styles.cell)
									.attrs(dropAttrs(place))
									.on('pointerenter', () => enteredPlace(place))
									.on('pointerleave', () => leftPlace(place))
									.children(panelView(panelId), dropLabel(place)),
							),
						),
						out.length === 0 && !model.drag?.moved
							? null
							: h.div
									.class(styles.tray)
									.attrs({ role: 'group', 'aria-label': m.notInComic(), ...dropAttrs(outPlace) })
									.on('pointerenter', () => enteredPlace(outPlace))
									.on('pointerleave', () => leftPlace(outPlace))
									.children(
										h.h3
											.class(styles.trayHeading)
											.attr('aria-hidden', 'true')
											.children(m.notInComic()),
										h.ol
											.class(styles.panelList)
											.children(
												out.map((panelId) =>
													h.li.key(panelId).class(styles.cell).children(panelView(panelId)),
												),
											),
										dropLabel(outPlace),
									),
					];
				};
				const panels = isPanelsComic(comic);

				const deletePageDialog = confirmDialog(h, {
					open: model.deletingPage !== null,
					title: m.deletePageTitle({ number: (model.deletingPage ?? 0) + 1 }),
					description: m.deletePageDescription(),
					confirm: m.deletePage(),
					onCancel: () => StoryboardMessage.CancelledDeletePage(),
					onConfirm: StoryboardMessage.ConfirmedDeletePage(),
				});

				// A closed popover has no portal.
				const popup = parts.portal(h.div)?.children(
					parts
						.positioner(h.div.class(styles.boxPositioner))
						.attr('data-add-box', '')
						.children(
							parts.popup(h.div.class(styles.drawer)).children(
								h.form
									.class(styles.boxForm)
									.attr('novalidate', '')
									.on('submit', StoryboardMessage.SubmittedAdd())
									.children(
										parts
											.title(h.h2.class(styles.boxTitle))
											.children(adding ? addLabel(comic, adding.index) : ''),
										h.label
											.class(styles.label)
											.attr('for', 'add-panel-instruction')
											.children(comic.written ? m.whatHappens() : m.addPanelInstruction()),
										parts.initialFocus(
											h.textarea
												.class(kit.textarea)
												.ref(InstructionField)
												.attrs({
													id: 'add-panel-instruction',
													rows: '3',
													...(adding?.empty
														? { 'aria-invalid': 'true', 'aria-describedby': 'add-panel-error' }
														: {}),
												})
												.value(adding?.instruction ?? '')
												.on('input', ({ value }) =>
													StoryboardMessage.ChangedInstruction({ text: value }),
												),
										),
										adding?.empty
											? h.p
													.class(styles.error)
													.attr('id', 'add-panel-error')
													.children(m.sceneEmpty())
											: null,
										h.div
											.class(styles.dialogActions)
											.children(
												h.button.class(kit.button).attr('type', 'submit').children(m.addPanel()),
												parts
													.close(h.button.class(kit.button).attr('type', 'button'))
													.children(m.cancel()),
											),
									),
							),
						),
				);

				return (
					h.nav
						.class(styles.storyboard)
						.attr('aria-labelledby', 'workspace-storyboard')
						// Only a press that hasn't become a drag yet hears its moves (REQ-713).
						.on('pointermove', ({ x, y }) =>
							model.drag !== null && !model.drag.moved
								? StoryboardMessage.MovedPointer({ x, y })
								: undefined,
						)
						.children(
							h.h2
								.class(styles.heading)
								.attr('id', 'workspace-storyboard')
								.children(m.storyboard()),
							h.ol.class(styles.slots).children(
								// A quick strip has no cover, so it offers none (#723).
								comic.layout === 'strip'
									? null
									: h.li
											.key(COVER_ID)
											.children(
												link({ _tag: 'Cover' }, COVER_ID, selection._tag === 'Cover').children(
													thumbnail(comic.cover, m.cover()),
													h.span.class(styles.slotLabel).children(m.cover()),
												),
											),
								card(0),
							),
							comic.panels.length === 0
								? h.p.class(styles.emptyNote).children(m.noPanelsYet())
								: panels
									? panelsList()
									: h.ol.class(styles.pages).children(pages.map((page, at) => pageView(page, at))),
							// A Panels comic has no pages to add (#896).
							comic.panels.length === 0 || panels
								? null
								: // At the foot of the left panel, in view however far the list scrolls (#900).
									h.button
										.class(kit.button, styles.addPage)
										.ref(AddPageButton)
										.attr('type', 'button')
										.on('click', StoryboardMessage.PressedAddPage())
										.children(m.addPage()),
							model.pagesFailed
								? h.p.class(styles.error).attr('role', 'alert').children(m.pagesNotSaved())
								: null,
							deletePageDialog,
							popup,
						)
				);
			},
		});
	},
});

export const Storyboard = StoryboardNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CreatePanel.layer,
			AddWrittenPanel.layer,
			MovePanel.layer,
			AddPage.layer,
			DeletePage.layer,
		),
	),
);
