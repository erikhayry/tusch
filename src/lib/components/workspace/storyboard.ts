import { Effect, Layer, Schema, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide';
import { Command, Component, Router, Subscription, UiSchema } from 'effect/ui';
import { Html, HtmlCommand, HtmlSubscription } from 'effect/ui/html';
import { Popover } from 'effect/ui/kit';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { isEmptyPage, pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { AddPage, DeletePage, MovePanel } from '#lib/features/pages/client/page-commands.ts';
import {
	type PanelPlace,
	PanelPlaceSchema,
	samePlace,
} from '#lib/features/pages/contracts/pages.ts';
import { AddWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import {
	FoldedPagesLive,
	GetFoldedPages,
	SaveFoldedPages,
} from '#lib/features/settings/client/folded-pages.ts';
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
import { icon } from '../icon/icon';
import { PreferencesNoDeps } from '../preferences/preferences';
import { StoredImage } from '../stored-image/stored-image';
import { ScrollIntoView } from './scroll-into-view';
import { addPanelActivity } from './add-panel-activity';
import { moveOf } from './move-menu';
import { hasOutOfDateLandscape, panelsNeedingImage, panelsNeedingLandscape } from './needs-image';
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
import rowsStyles from './storyboard.module.css';
import boxStyles from './box.module.css';
import textStyles from './text.module.css';
import dialogStyles from './dialog.module.css';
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
	/** The page the page tools' Delete page is deleting, for focus to go to Add page after. */
	deletingPage: Schema.NullOr(Schema.Number),
	/** The pages folded shut since the list opened; until one is, what this browser kept (#892). */
	folded: Schema.NullOr(Schema.Array(Schema.Int)),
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
	ToggledPage: { page: Schema.Int },
	ChoseCover: {},
	SavedFolded: {},
	Moved: { panelId: Schema.String },
	PressedAddPage: {},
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

export const StoryboardEvents = UiSchema.TaggedEnum({
	/** Its "Cover and settings" row was chosen: on a phone, they open in a sheet (#892). */
	ChoseCover: {},
});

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

/** The folded pages: those folded since the list opened, else what this browser kept (#892). */
const foldedOf = (
	toggled: ReadonlyArray<number> | null,
	stored: AsyncResult.AsyncResult<ReadonlyArray<number>, unknown>,
): ReadonlyArray<number> => toggled ?? (AsyncResult.isSuccess(stored) ? stored.value : []);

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
	events: StoryboardEvents,
	queries: {
		folded: { query: GetFoldedPages, args: ({ props }) => ({ comicId: props.comic.id }) },
	},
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
		deletingPage: null,
		folded: null,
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
		// A page folds open or shut, and the list keeps it for this comic (#892).
		ToggledPage: ($, { page }) => {
			const was = foldedOf($.model.folded, $.queries.folded);
			const pages = was.includes(page)
				? was.filter((at) => at !== page)
				: [...was, page].toSorted((a, b) => a - b);
			return $.evolve({ folded: () => pages }).run(
				SaveFoldedPages.make({ comicId: $.props.comic.id, pages }).pipe(
					Command.as(StoryboardMessage.SavedFolded()),
				),
			);
		},
		SavedFolded: ($) => $.model,
		ChoseCover: ($) => $.emit(StoryboardEvents.ChoseCover()),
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
			const over = moveOf($.props.comic, drag.panelId, place, true) === undefined ? null : place;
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
			const move = drag?.over ? moveOf($.props.comic, drag.panelId, drag.over, true) : undefined;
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
				.class(rowsStyles.slot)
				.ref(thumbRef(key))
				.attr('href', hrefOf(comic.id, target))
				.attrs(current ? { 'aria-current': 'page' } : {});

		/** A row's small picture, or an empty square in its place. */
		const thumbnail = (image: Comic['cover']) => {
			const shown = shownVariant(image);
			return shown && image
				? StoredImage(h, {
						key: shown.src,
						props: { src: shown.src, alt: '', width: shown.width, height: shown.height },
					})
				: h.span.class(rowsStyles.emptyThumb).attr('aria-hidden', 'true');
		};

		const card = (index: number) =>
			model.request?.index === index
				? h.li
						.key(`adding-${model.runs}`)
						.class(rowsStyles.addingSlot)
						.children(
							ActivityCard(h, {
								key: `add-panel-${model.runs}-${model.request.failure ? 'failed' : 'running'}`,
								props: {
									activity: addPanelActivity(model.request.failure, h.reads.preferences.provider),
								},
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
				// The pages as a compact tree (#892): each page a row that folds, its panels one line each.
				const pages = pagesOf(comic);
				const numbers = new Map(comic.panels.map((panel, index) => [panel.id, index + 1]));
				const panelsById = new Map(comic.panels.map((panel) => [panel.id, panel]));
				const needImage = new Set(panelsNeedingImage(comic).map(({ panel }) => panel.id));
				const needLandscape = new Set(panelsNeedingLandscape(comic).map(({ id }) => id));
				const folded = new Set(foldedOf(model.folded, h.queries.folded));

				// A drag over a slot or the "Not in comic" area outlines it and says "Drop here" (REQ-713).
				// The handlers send only while a drag has moved, so hovering stays out of the log.
				const overPlace = (place: PanelPlace) => {
					const over = model.drag?.over;
					return over !== null && over !== undefined && samePlace(over, place);
				};
				const dropAttrs = (place: PanelPlace) =>
					overPlace(place) ? { 'data-drop-target': '' } : {};
				const dropLabel = (place: PanelPlace) =>
					overPlace(place) ? h.span.class(rowsStyles.dropHere).children(m.dropHere()) : null;
				const enteredPlace = (place: PanelPlace) =>
					model.drag?.moved ? StoryboardMessage.EnteredPlace({ place }) : undefined;
				const leftPlace = (place: PanelPlace) =>
					model.drag?.moved ? StoryboardMessage.LeftPlace({ place }) : undefined;

				/**
				 * A panel's row: its small picture and name, which select it, and the add card after it.
				 * Its Move to… is in its settings (#892).
				 */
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
								thumbnail(panel.image),
								h.span.class(rowsStyles.slotLabel).children(m.panelNumber({ number })),
								h.span.class(rowsStyles.slotTitle).children(panel.editorialTitle),
								drawing === panelId
									? h.span.class(rowsStyles.badge).children(m.drawingNow())
									: null,
								// A strip's panel whose image couldn't be made (REQ-583-4).
								drawing !== panelId && needImage.has(panelId)
									? h.span
											.class(rowsStyles.badge)
											.children(h.span.attr('aria-hidden', 'true').children('⚠ '), m.needsImage())
									: null,
								// A Pages comic's panel with a portrait and no landscape yet (#898).
								drawing !== panelId && needLandscape.has(panelId)
									? h.span.class(rowsStyles.badge).children(m.needsLandscape())
									: null,
								// Its portrait was redrawn after its landscape was made (#883).
								drawing !== panelId && hasOutOfDateLandscape(comic, panel)
									? h.span.class(rowsStyles.badge).children(m.landscapeOutOfDate())
									: null,
							),
						card(number) === null ? null : h.ul.class(rowsStyles.cellAdd).children(card(number)),
					];
				};

				/** A row in a page or the Panels list: a panel, or an empty slot to drop one in. */
				const placeRow = (panelId: string | null, key: string, place: PanelPlace) =>
					h.li
						.key(key)
						.class(rowsStyles.cell)
						.attrs(dropAttrs(place))
						.on('pointerenter', () => enteredPlace(place))
						.on('pointerleave', () => leftPlace(place))
						.children(
							panelId === null
								? h.span.class(rowsStyles.emptyCell).children(m.emptySlot())
								: panelView(panelId),
							dropLabel(place),
						);

				const pageView = (page: ComicPage, at: number) => {
					const number = at + 1;
					const open = !folded.has(at);
					const slotsId = `storyboard-page-${number}-slots`;
					const current = selection._tag === 'Page' && selection.page === number;
					return h.li
						.key(`page-${at}`)
						.class(rowsStyles.page)
						.attrs({ 'aria-labelledby': `storyboard-page-${number}`, 'data-page': String(number) })
						.children(
							h.div.class(rowsStyles.pageRow).children(
								h.h3
									.class(rowsStyles.pageHeading)
									.attr('id', `storyboard-page-${number}`)
									.children(
										h.button
											.class(rowsStyles.fold)
											.attrs({
												type: 'button',
												'aria-expanded': open ? 'true' : 'false',
												'aria-controls': slotsId,
											})
											.on('click', StoryboardMessage.ToggledPage({ page: at }))
											.children(
												icon(h, open ? ChevronDown : ChevronRight),
												m.pageNumber({ number }),
											),
									),
								h.span.class(rowsStyles.pageLayout).children(LAYOUT_NAMES[page.layout]()),
								// The page's address, which selects it and opens its settings; on a phone, the
								// Pages list closes and the page comes into view (#810, #892).
								h.a
									.class(rowsStyles.pageSettings)
									.attrs({
										href: AppRoute.Page.href({ params: { comicId: comic.id, page: number } }),
										'aria-label': m.pageSettings({ number }),
										...(current ? { 'aria-current': 'page' } : {}),
									})
									.children(icon(h, SlidersHorizontal)),
							),
							open ? misfitNote(h, comic, page.layout, rowsStyles.misfit) : null,
							h.ol
								.class(rowsStyles.pageGrid)
								.attrs({
									id: slotsId,
									'aria-label': m.pageSlots({ number }),
									...(open ? {} : { hidden: '' }),
								})
								.children(
									page.slots.map((panelId, slot) =>
										placeRow(panelId, panelId ?? `empty-${slot}`, { page: at, slot }),
									),
								),
						);
				};

				/**
				 * The one "Not in comic" area, under the pages (#892) or a Panels comic's panels (#896):
				 * every panel kept out of the comic. A drop on it puts the dragged panel in its own page's
				 * tray, so it stays near where it was.
				 */
				const outArea = () => {
					const out = pages.flatMap(({ side }) => side);
					const outPlace: PanelPlace = { page: 0, slot: null };
					return out.length === 0 && !model.drag?.moved
						? null
						: h.div
								.class(rowsStyles.tray)
								.attrs({ role: 'group', 'aria-label': m.notInComic(), ...dropAttrs(outPlace) })
								.on('pointerenter', () => enteredPlace(outPlace))
								.on('pointerleave', () => leftPlace(outPlace))
								.children(
									h.h3
										.class(rowsStyles.trayHeading)
										.attr('aria-hidden', 'true')
										.children(m.notInComic()),
									h.ol
										.class(rowsStyles.panelList)
										.children(
											out.map((panelId) =>
												h.li.key(panelId).class(rowsStyles.cell).children(panelView(panelId)),
											),
										),
									dropLabel(outPlace),
								);
				};

				/**
				 * A Panels comic's list (#896): its panels in reading order, with no pages. A drop on a
				 * panel puts the dragged one in its place in the order.
				 */
				const panelsList = () =>
					h.ol
						.class(rowsStyles.panelList)
						.children(
							pages.flatMap((page, at) =>
								page.slots.flatMap((panelId, slot) =>
									panelId === null ? [] : [placeRow(panelId, panelId, { page: at, slot })],
								),
							),
						);
				const panels = isPanelsComic(comic);

				// A closed popover has no portal.
				const popup = parts.portal(h.div)?.children(
					parts
						.positioner(h.div.class(boxStyles.boxPositioner))
						.attr('data-add-box', '')
						.children(
							parts.popup(h.div.class(boxStyles.drawer)).children(
								h.form
									.class(boxStyles.boxForm)
									.attr('novalidate', '')
									.on('submit', StoryboardMessage.SubmittedAdd())
									.children(
										parts
											.title(h.h2.class(boxStyles.boxTitle))
											.children(adding ? addLabel(comic, adding.index) : ''),
										h.label
											.class(textStyles.label)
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
													.class(textStyles.error)
													.attr('id', 'add-panel-error')
													.children(m.sceneEmpty())
											: null,
										h.div
											.class(dialogStyles.dialogActions)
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
							// The tab names the list on screen; the heading names it to a screen reader (#892).
							h.h2
								.class(textStyles.visuallyHidden)
								.attr('id', 'workspace-storyboard')
								.children(m.storyboard()),
							h.ol.class(rowsStyles.slots).children(
								// A quick strip has no cover, so it offers none (#723).
								comic.layout === 'strip'
									? null
									: h.li.key(COVER_ID).children(
											link({ _tag: 'Cover' }, COVER_ID, selection._tag === 'Cover')
												.on('click', StoryboardMessage.ChoseCover())
												.children(
													thumbnail(comic.cover),
													h.span.class(rowsStyles.slotLabel).children(m.coverAndSettings()),
												),
										),
								card(0),
							),
							comic.panels.length === 0
								? h.p.class(rowsStyles.emptyNote).children(m.noPanelsYet())
								: [
										panels
											? panelsList()
											: h.ol
													.class(rowsStyles.pages)
													.children(pages.map((page, at) => pageView(page, at))),
										outArea(),
									],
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
								? h.p.class(textStyles.error).attr('role', 'alert').children(m.pagesNotSaved())
								: null,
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
			FoldedPagesLive,
		),
	),
);
