import { Layer, Schema } from 'effect';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { makeToggleGroup, ToggleGroup } from 'effect/ui/kit';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { indexAt, isEmptyPage, pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { MovePanel, SetPageLayout } from '#lib/features/pages/client/page-commands.ts';
import { AddWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import {
	PanelTextKindSchema,
	PanelTextSchema,
	type PanelTextKind,
} from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import {
	ComicSchema,
	type PageLayout,
	PageLayoutSchema,
	type Panel,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { ActivityCard } from '../activity-card/activity-card';
import { boxLookOf } from '../box-looks/box-looks';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { isTallCell } from '../reader/reading-order';
import { StoredImage } from '../stored-image/stored-image';
import { addPanelActivity } from '../workspace/add-panel-activity';
import { moveMenu, pickMenu, placeFrom } from '../workspace/move-menu';
import { layoutPicker } from '../workspace/layout-picker';
import { misfitNote } from '../workspace/page-layouts';
import { PanelText } from '../workspace/panel-text';
import styles from './page-mode.module.css';
import boxStyles from '../workspace/box-edit.module.css';
import kit from '../kit/controls.module.css';

/** How the canvas draws the page: as a wide screen or a phone shows it (REQ-496-6). */
const PreviewSchema = Schema.Literals(['wide', 'phone']);
type Preview = typeof PreviewSchema.Type;

const PREVIEWS: ReadonlyArray<{ readonly value: Preview; readonly label: () => string }> = [
	{ value: 'wide', label: () => m.previewWide() },
	{ value: 'phone', label: () => m.previewPhone() },
];

const PreviewGroup = makeToggleGroup({ value: PreviewSchema });

/** The changes page mode writes, each with its own alert when it isn't kept. */
const FailedChangeSchema = Schema.Literals(['layout', 'pages', 'text']);

const PageModeModel = Schema.Struct({
	/** The panel the inspector shows. */
	selected: Schema.NullOr(Schema.String),
	preview: PreviewSchema,
	moveOpen: Schema.Boolean,
	/** A save or a move is being written, so another waits (REQ-032). */
	busy: Schema.Boolean,
	/** What the last change that wasn't saved was: its alert says so. */
	failed: Schema.NullOr(FailedChangeSchema),
	/** The caption or line being edited in place on the canvas, with what is typed. */
	boxEdit: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			kind: PanelTextKindSchema,
			index: Schema.Number,
			text: Schema.String,
			empty: Schema.Boolean,
		}),
	),
	/** The empty slot whose "Add panel here" form is open, with what is typed. */
	adding: Schema.NullOr(
		Schema.Struct({ slot: Schema.Number, instruction: Schema.String, empty: Schema.Boolean }),
	),
	/** A new panel being written for a slot: running, or failed with why (REQ-445). */
	request: Schema.NullOr(
		Schema.Struct({
			slot: Schema.Number,
			instruction: Schema.String,
			failure: Schema.NullOr(
				Schema.Struct({
					reason: GenerationFailureReasonSchema,
					details: Schema.NullOr(Schema.String),
				}),
			),
		}),
	),
	/** Counts requests, so each card starts its clock at 0:00. */
	runs: Schema.Number,
	/** The empty slot whose "Move a panel here" menu is open. */
	moveHere: Schema.NullOr(Schema.Number),
	/** The panel whose image is being drawn, marked on the canvas (REQ-301). */
	/** "Delete page" is asking first (REQ-593-8). */
	deletingPage: Schema.Boolean,
});
type PageModeModel = typeof PageModeModel.Type;

export const PageModeMessage = UiSchema.TaggedEnum({
	PickedLayout: { value: Schema.Array(PageLayoutSchema) },
	PickedPreview: { value: Schema.Array(PreviewSchema) },
	Selected: { value: Schema.Array(Schema.String) },
	Saved: {},
	Failed: { change: FailedChangeSchema },
	OpenedMove: {},
	ClosedMove: {},
	PickedMove: { value: Schema.String },
	Moved: {},
	StartedBoxEdit: { panelId: Schema.String, kind: PanelTextKindSchema, index: Schema.Number },
	ChangedBoxEdit: { text: Schema.String },
	CancelledBoxEdit: {},
	SubmittedBoxEdit: {},
	KeptBoxEdit: {},
	OpenedAddHere: { slot: Schema.Number },
	ChangedAddHere: { text: Schema.String },
	CancelledAddHere: {},
	SubmittedAddHere: {},
	AddedHere: { panelId: Schema.String },
	FailedAddHere: { reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) },
	CancelledRequest: {},
	TriedAgain: {},
	ClosedFailure: {},
	OpenedMoveHere: { slot: Schema.Number },
	ClosedMoveHere: {},
	PickedMoveHere: { slot: Schema.Number, panelId: Schema.String },
	MovedHere: { panelId: Schema.String },
	AskedDeletePage: {},
	CancelledDeletePage: {},
	ConfirmedDeletePage: {},
	ClosedInspector: {},
});

/** Changes to the pages are redrawn before the next one starts. */
const REDRAWN = '10 seconds';

/** Applies the picked layout at once: one domain command, one write (#798). */
const save = (
	props: { readonly comic: { readonly id: string }; readonly page: number },
	layout: PageLayout,
) =>
	SetPageLayout.make({ comicId: props.comic.id, page: props.page - 1, layout }).pipe(
		Command.match({
			onSuccess: () => PageModeMessage.Saved(),
			onFailure: () => PageModeMessage.Failed({ change: 'layout' }),
		}),
		Command.afterRefetch(REDRAWN),
	);

const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);

const panelRef = (panelId: string) => Html.ref(`PageMode.panel-${panelId}`, 'button');
const boxRef = (panelId: string, kind: PanelTextKind, index: number) =>
	Html.ref(`PageMode.box-${panelId}-${kind}-${index}`, 'button');
const addHereRef = (slot: number) => Html.ref(`PageMode.add-here-${slot}`, 'button');
const BoxField = Html.ref('PageMode.box-field', 'input');
const DeletePageButton = Html.ref('PageMode.delete-page', 'button');

const Navigation = Router.navigable(AppRoute);
const AddField = Html.ref('PageMode.add-field', 'textarea');

/** The text of a caption or a line, if the panel has it. */
const textAt = (panel: Panel | undefined, kind: PanelTextKind, index: number) =>
	kind === 'caption' ? panel?.captions[index] : panel?.dialogue[index]?.text;

/** Writes a new panel into the empty slot it was asked for, as the storyboard's add does. */
const requestPanel = (
	comic: { readonly id: string } & typeof ComicSchema.Type,
	place: { readonly page: number; readonly slot: number },
	instruction: string,
) =>
	CreatePanel.make({
		comicId: comic.id,
		index: indexAt(comic, place),
		instruction,
		place,
	}).pipe(
		Command.match({
			onSuccess: ({ panelId }) => PageModeMessage.AddedHere({ panelId }),
			onFailure: ({ reason, details }) => PageModeMessage.FailedAddHere({ reason, details }),
		}),
		// The new panel is on the page before the card goes, so focus can move to it.
		Command.afterRefetch(REDRAWN),
	);

const FAILED_WORDS = {
	layout: () => m.layoutNotSaved(),
	pages: () => m.pagesNotSaved(),
	text: () => m.textNotSaved(),
} as const;

const running = (model: PageModeModel) => model.request !== null && model.request.failure === null;

/** The picture a canvas cell shows: the variant its cell's shape needs. */
const variantOf = (image: ResponsivePanelImage | undefined, tall: boolean) =>
	tall ? (image?.portrait ?? image?.landscape) : (image?.landscape ?? image?.portrait);

/**
 * Page edit mode (docs/v2/ux-proposal.md, "Page edit mode"): one page drawn as readers see it,
 * with its layout. A picked layout is written at once, in one write, as in the workspace's
 * right panel (#798).
 */
/**
 * Page mode tells the App which panel is picked: the App holds the comic's panel image, so
 * its request outlives this view (#738, REQ-301-4).
 */
export const PageModeEvents = UiSchema.TaggedEnum({
	Picked: { panelId: Schema.NullOr(Schema.String) },
});

export const PageModeNoDeps = Html.component({
	name: 'PageMode',
	props: Schema.Struct({
		title: Schema.String,
		comic: ComicSchema,
		/** The page, counted from 1 as its address has it. */
		page: Schema.Number,
		/** The panel whose image is being made, from the App's panel image. */
		drawing: Schema.NullOr(Schema.String),
	}),
	model: PageModeModel,
	message: PageModeMessage,
	events: PageModeEvents,
	// The picked panel's image, which the App holds and places here.
	slots: ['panelImage'],
}).make({
	init: (): PageModeModel => ({
		selected: null,
		preview: 'wide',
		moveOpen: false,
		busy: false,
		failed: null,
		boxEdit: null,
		adding: null,
		request: null,
		runs: 0,
		moveHere: null,
		deletingPage: false,
	}),
	update: {
		// A layout applies at once (#798); pressing the pressed one keeps it.
		PickedLayout: ($, { value: [layout] }) => {
			const saved = pagesOf($.props.comic)[$.props.page - 1]?.layout;
			return layout === undefined || layout === saved || $.model.busy
				? $.model
				: $.evolve({ busy: true, failed: () => null }).run(save($.props, layout));
		},
		PickedPreview: ($, { value: [preview] }) =>
			preview === undefined ? $.model : $.evolve({ preview: () => preview }),
		Selected: ($, { value: [panelId] }) =>
			$.evolve({ selected: () => panelId ?? null, moveOpen: false }).emit(
				PageModeEvents.Picked({ panelId: panelId ?? null }),
			),
		Saved: ($) => $.evolve({ busy: false }),
		Failed: ($, { change }) => $.evolve({ busy: false, failed: () => change }),
		OpenedMove: ($) => $.evolve({ moveOpen: true }),
		ClosedMove: ($) => $.evolve({ moveOpen: false }),
		PickedMove: ($, { value }) => {
			const closed = $.evolve({ moveOpen: false });
			const to = placeFrom(value);
			const panelId = $.model.selected;
			if (to === undefined || panelId === null || $.model.busy) {
				return closed;
			}
			return closed.evolve({ busy: true, failed: () => null }).run(
				MovePanel.make({ comicId: $.props.comic.id, panelId, to }).pipe(
					Command.match({
						onSuccess: () => PageModeMessage.Moved(),
						onFailure: () => PageModeMessage.Failed({ change: 'pages' }),
					}),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		Moved: ($) => $.evolve({ busy: false }),
		// A box on the canvas opens its text in place, and the inspector shows its panel.
		StartedBoxEdit: ($, { panelId, kind, index }) => {
			const panel = $.props.comic.panels.find(({ id }) => id === panelId);
			const text = textAt(panel, kind, index);
			if (text === undefined || $.model.busy) {
				return $.model;
			}
			return $.evolve({
				selected: () => panelId,
				boxEdit: () => ({ panelId, kind, index, text, empty: false }),
			})
				.run(focusOn(BoxField))
				.emit(PageModeEvents.Picked({ panelId }));
		},
		ChangedBoxEdit: ($, { text }) =>
			$.evolve({ boxEdit: (edit) => edit && { ...edit, text, empty: false } }),
		CancelledBoxEdit: ($) => {
			const edit = $.model.boxEdit;
			return edit === null
				? $.model
				: $.evolve({ boxEdit: () => null }).run(
						focusOn(boxRef(edit.panelId, edit.kind, edit.index)),
					);
		},
		// One edit, one write (REQ-019, REQ-020); an empty box is refused where it is typed.
		SubmittedBoxEdit: ($) => {
			const edit = $.model.boxEdit;
			if (edit === null || $.model.busy) {
				return $.model;
			}
			const text = Schema.decodeUnknownOption(PanelTextSchema)(edit.text);
			if (text._tag === 'None') {
				return $.evolve({ boxEdit: () => ({ ...edit, empty: true }) });
			}
			const { panelId, kind, index } = edit;
			return $.evolve({ busy: true, failed: () => null }).run(
				ChangePanelText.make({
					comicId: $.props.comic.id,
					panelId,
					change: { _tag: 'Edit', kind, index, text: text.value },
				}).pipe(
					Command.match({
						onSuccess: () => PageModeMessage.KeptBoxEdit(),
						onFailure: () => PageModeMessage.Failed({ change: 'text' }),
					}),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		KeptBoxEdit: ($) => {
			const edit = $.model.boxEdit;
			const done = $.evolve({ boxEdit: () => null, busy: false });
			return edit === null ? done : done.run(focusOn(boxRef(edit.panelId, edit.kind, edit.index)));
		},
		// One new panel at a time: while one is written, the slots open nothing (REQ-032).
		OpenedAddHere: ($, { slot }) =>
			running($.model)
				? $.model
				: $.evolve({
						adding: () => ({ slot, instruction: '', empty: false }),
						moveHere: () => null,
					}).run(focusOn(AddField)),
		ChangedAddHere: ($, { text }) =>
			$.evolve({ adding: (adding) => adding && { ...adding, instruction: text, empty: false } }),
		CancelledAddHere: ($) => {
			const adding = $.model.adding;
			return adding === null
				? $.model
				: $.evolve({ adding: () => null }).run(focusOn(addHereRef(adding.slot)));
		},
		SubmittedAddHere: ($) => {
			const { adding } = $.model;
			if (adding === null || running($.model) || $.model.busy) {
				return $.model;
			}
			const { comic } = $.props;
			const place = { page: $.props.page - 1, slot: adding.slot };
			// A written comic's panel is the scene the user wrote, added at once (REQ-524-2).
			if (comic.written) {
				const scene = Schema.decodeUnknownOption(PanelTextSchema)(adding.instruction);
				return scene._tag === 'None'
					? $.evolve({ adding: () => ({ ...adding, empty: true }) })
					: $.evolve({ adding: () => null, busy: true, failed: () => null }).run(
							AddWrittenPanel.make({
								comicId: comic.id,
								index: indexAt(comic, place),
								scene: scene.value,
								place,
							}).pipe(
								Command.match({
									onSuccess: (panelId) => PageModeMessage.AddedHere({ panelId }),
									onFailure: () => PageModeMessage.Failed({ change: 'pages' }),
								}),
								Command.afterRefetch(REDRAWN),
							),
						);
			}
			return $.evolve({
				adding: () => null,
				request: () => ({ slot: adding.slot, instruction: adding.instruction, failure: null }),
				runs: (n) => n + 1,
			}).run(requestPanel(comic, place, adding.instruction));
		},
		// After an AI request, focus goes to the result: the new panel, picked on the canvas.
		AddedHere: ($, { panelId }) =>
			$.evolve({ request: () => null, busy: false, selected: () => panelId })
				.run(focusOn(panelRef(panelId)))
				.emit(PageModeEvents.Picked({ panelId })),
		FailedAddHere: ($, { reason, details }) =>
			$.evolve({ request: (request) => request && { ...request, failure: { reason, details } } }),
		CancelledRequest: ($) => {
			const slot = $.model.request?.slot ?? 0;
			return $.evolve({ request: () => null }).run(
				Command.interrupt(CreatePanel),
				focusOn(addHereRef(slot)),
			);
		},
		TriedAgain: ($) => {
			const { request } = $.model;
			if (request === null || running($.model)) {
				return $.model;
			}
			const place = { page: $.props.page - 1, slot: request.slot };
			return $.evolve({ request: () => ({ ...request, failure: null }), runs: (n) => n + 1 }).run(
				requestPanel($.props.comic, place, request.instruction),
			);
		},
		// The slot's form opens again with what was asked (REQ-449-3).
		ClosedFailure: ($) => {
			const { request } = $.model;
			return request === null
				? $.model
				: $.evolve({
						request: () => null,
						adding: () => ({ slot: request.slot, instruction: request.instruction, empty: false }),
					}).run(focusOn(AddField));
		},
		OpenedMoveHere: ($, { slot }) => $.evolve({ moveHere: () => slot }),
		ClosedMoveHere: ($) => $.evolve({ moveHere: () => null }),
		PickedMoveHere: ($, { slot, panelId }) => {
			const closed = $.evolve({ moveHere: () => null });
			if ($.model.busy) {
				return closed;
			}
			const to = { page: $.props.page - 1, slot };
			return closed.evolve({ busy: true, failed: () => null }).run(
				MovePanel.make({ comicId: $.props.comic.id, panelId, to }).pipe(
					Command.match({
						onSuccess: () => PageModeMessage.MovedHere({ panelId }),
						onFailure: () => PageModeMessage.Failed({ change: 'pages' }),
					}),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		// Focus follows the panel to the slot it now fills.
		MovedHere: ($, { panelId }) =>
			$.evolve({ busy: false, selected: () => panelId })
				.run(focusOn(panelRef(panelId)))
				.emit(PageModeEvents.Picked({ panelId })),
		// Only an empty page goes (REQ-593-8).
		AskedDeletePage: ($) => {
			const page = pagesOf($.props.comic)[$.props.page - 1];
			return page === undefined || !isEmptyPage(page) || $.model.busy
				? $.model
				: $.evolve({ deletingPage: true });
		},
		CancelledDeletePage: ($) => $.evolve({ deletingPage: false }).run(focusOn(DeletePageButton)),
		/**
		 * The page's address goes first, to the storyboard, which deletes the page and moves focus
		 * to Add page. Deleting here first would leave this address naming a page that is gone.
		 */
		ConfirmedDeletePage: ($) => {
			if (!$.model.deletingPage) {
				return $.model;
			}
			const { comic, page } = $.props;
			return $.evolve({ deletingPage: false }).run(
				Navigation.Comic.push({ params: { comicId: comic.id }, search: { deletePage: page } }).pipe(
					Command.asNoop,
				),
			);
		},
		// The narrow screen's sheet closes by putting the panel down; focus goes back to it.
		ClosedInspector: ($) => {
			const panelId = $.model.selected;
			const closed = $.evolve({ selected: () => null, boxEdit: () => null }).emit(
				PageModeEvents.Picked({ panelId: null }),
			);
			return panelId === null ? closed : closed.run(focusOn(panelRef(panelId)));
		},
	},
	head: ($) => [Head.title(m.pageModeTitle({ title: $.props.title, number: $.props.page }))],
	view: (h, model) => {
		const { comic, page: number } = h.props;
		const pages = pagesOf(comic);
		const saved = pages[number - 1];
		if (saved === undefined) {
			return h.p.children(m.pageNotFound());
		}
		const shown = saved;
		const panels = new Map(comic.panels.map((panel, index) => [panel.id, { panel, index }]));
		const phone = model.preview === 'phone';
		const looks = { caption: boxLookOf(comic, 'caption'), speech: boxLookOf(comic, 'speech') };

		const styled = <B extends { readonly attr: (name: 'style', value: string) => B }>(
			box: B,
			style: string | null,
		) => (style === null ? box : box.attr('style', style));

		/** The field a box turns into while its text is edited in place. */
		const boxField = (kind: PanelTextKind, index: number) => {
			const edit = model.boxEdit;
			if (edit === null) {
				return null;
			}
			const label = kind === 'caption' ? m.editCaption : m.editLine;
			return h.form
				.key(`edit-${kind}-${index}`)
				.class(boxStyles.boxForm)
				.attr('novalidate', '')
				.on('submit', PageModeMessage.SubmittedBoxEdit())
				.children(
					h.input
						.class(boxStyles.boxInput)
						.ref(BoxField)
						.attrs({
							type: 'text',
							'aria-label': label({ number: index + 1 }),
							...(edit.empty
								? { 'aria-invalid': 'true', 'aria-describedby': 'page-mode-box-error' }
								: {}),
						})
						.value(edit.text)
						.on('input', ({ value }) => PageModeMessage.ChangedBoxEdit({ text: value }))
						.on('keydown', ({ key }) =>
							key === 'Escape' ? PageModeMessage.CancelledBoxEdit() : undefined,
						),
					edit.empty
						? h.p
								.class(boxStyles.boxError)
								.attr('id', 'page-mode-box-error')
								.children(m.textEmpty())
						: null,
					h.span
						.class(boxStyles.boxActions)
						.children(
							h.button.class(kit.button).attr('type', 'submit').children(m.save()),
							h.button
								.class(kit.button)
								.attr('type', 'button')
								.on('click', PageModeMessage.CancelledBoxEdit())
								.children(m.cancel()),
						),
				);
		};

		/**
		 * What sits over a panel's picture, as the reader draws it: each caption and line a button
		 * that edits its text in place (REQ-019, REQ-020).
		 */
		const boxes = (panel: Panel) => {
			const editing = (kind: PanelTextKind, index: number) =>
				model.boxEdit?.panelId === panel.id &&
				model.boxEdit.kind === kind &&
				model.boxEdit.index === index;
			const box = (kind: PanelTextKind, index: number, text: string) => {
				if (editing(kind, index)) {
					return boxField(kind, index);
				}
				const look = kind === 'caption' ? looks.caption : looks.speech;
				const label = kind === 'caption' ? m.editCaptionText : m.editLineText;
				return styled(h.button.class(...look.classes, boxStyles.box), look.style)
					.key(`${kind}-${index}`)
					.ref(boxRef(panel.id, kind, index))
					.attrs({ type: 'button', 'aria-label': label({ number: index + 1, text }) })
					.on('click', PageModeMessage.StartedBoxEdit({ panelId: panel.id, kind, index }))
					.children(text);
			};
			return h.div
				.class(styles.boxes)
				.children(
					...panel.captions.map((caption, index) => box('caption', index, caption)),
					h.span.class(styles.spacer),
					...panel.dialogue.map(({ text }, index) => box('line', index, text)),
				);
		};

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

		/**
		 * An empty slot: a new panel written for it, or one of the comic's panels moved into it
		 * (REQ-445, REQ-593-2). While a panel is written for it, the card takes its place.
		 */
		const emptySlot = (slot: number) => {
			const { request, adding } = model;
			if (request?.slot === slot) {
				return ActivityCard(h, {
					key: `add-panel-${model.runs}-${request.failure ? 'failed' : 'running'}`,
					props: { activity: addPanelActivity(request.failure) },
					onEmit: {
						Cancelled: () => PageModeMessage.CancelledRequest(),
						TriedAgain: () => PageModeMessage.TriedAgain(),
						Closed: () => PageModeMessage.ClosedFailure(),
					},
				});
			}
			if (adding?.slot === slot) {
				const fieldId = `page-mode-add-${slot}`;
				return h.form
					.class(styles.addForm)
					.attr('novalidate', '')
					.on('submit', PageModeMessage.SubmittedAddHere())
					.children(
						h.label
							.class(styles.toolLabel)
							.attr('for', fieldId)
							.children(comic.written ? m.whatHappens() : m.addPanelInstruction()),
						h.textarea
							.class(kit.textarea)
							.ref(AddField)
							.attrs({
								id: fieldId,
								rows: '3',
								...(adding.empty
									? { 'aria-invalid': 'true', 'aria-describedby': `${fieldId}-error` }
									: {}),
							})
							.value(adding.instruction)
							.on('input', ({ value }) => PageModeMessage.ChangedAddHere({ text: value }))
							.on('keydown', ({ key }) =>
								key === 'Escape' ? PageModeMessage.CancelledAddHere() : undefined,
							),
						adding.empty
							? h.p.class(styles.error).attr('id', `${fieldId}-error`).children(m.sceneEmpty())
							: null,
						h.span
							.class(styles.actions)
							.children(
								h.button.class(kit.primary).attr('type', 'submit').children(m.addPanel()),
								h.button
									.class(kit.button)
									.attr('type', 'button')
									.on('click', PageModeMessage.CancelledAddHere())
									.children(m.cancel()),
							),
					);
			}
			const others = comic.panels.flatMap((panel, index) =>
				shown.slots[slot] === panel.id
					? []
					: [{ value: panel.id, label: m.panelNumber({ number: index + 1 }) }],
			);
			return h.div.class(styles.emptySlot).children(
				h.span.children(m.emptySlot()),
				// No new panel while one is written.
				h.button
					.class(kit.button)
					.ref(addHereRef(slot))
					.attrs({ type: 'button', 'aria-label': m.addPanelHereSlot({ slot: slot + 1 }) })
					.disabled(running(model))
					.on('click', PageModeMessage.OpenedAddHere({ slot }))
					.children(m.addPanelHere()),
				others.length === 0
					? null
					: pickMenu(h, {
							key: `move-here-${slot}`,
							label: m.movePanelHereSlot({ slot: slot + 1 }),
							text: m.movePanelHere(),
							open: model.moveHere === slot,
							// Only the open menu lists the panels.
							items: model.moveHere === slot ? others : [],
							classes: {
								root: styles.moveMenu,
								trigger: kit.button,
								positioner: styles.movePositioner,
								popup: kit.popup,
								item: kit.item,
							},
							onOpen: () => PageModeMessage.OpenedMoveHere({ slot }),
							onClose: () => PageModeMessage.ClosedMoveHere(),
							onPick: (panelId) => PageModeMessage.PickedMoveHere({ slot, panelId }),
						}),
			);
		};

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
						.item({ element: h.button.class(styles.panel).ref(panelRef(panelId)), value: panelId })
						.children(
							picture(found.panel, tall),
							h.props.drawing === panelId
								? h.span.class(styles.badge).children(m.drawingNow())
								: null,
							h.span.class(styles.panelLabel).children(m.panelNumber({ number: found.index + 1 })),
						);
				};
				const panelCell = (panelId: string, tall: boolean) => {
					const found = panels.get(panelId);
					return [panelButton(panelId, tall), found === undefined ? null : boxes(found.panel)];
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
												? emptySlot(slot)
												: panelCell(panelId, phone || isTallCell(shown.layout, slot)),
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

		const picker = layoutPicker(h, {
			key: 'layout',
			comic,
			layout: shown.layout,
			label: m.layout(),
			onPick: (layout) =>
				PageModeMessage.PickedLayout({ value: layout === undefined ? [] : [layout] }),
		});

		const previewPicker = PreviewGroup(h, {
			props: { value: [model.preview], items: PREVIEWS.map(({ value }) => ({ value })) },
			onEmit: ({ value }) => PageModeMessage.PickedPreview({ value }),
			view: (group) =>
				group
					.root(h.div.class(styles.choices).attr('aria-label', m.previewAs()))
					.children(
						PREVIEWS.map(({ value, label }) =>
							group.item({ element: h.button.class(kit.button), value }).children(label()),
						),
					),
		});

		const selected =
			model.selected === null || !ids.includes(model.selected)
				? undefined
				: panels.get(model.selected);
		const heading = (text: string) =>
			h.h2.class(styles.heading).attr('id', 'page-mode-inspector').children(text);

		const shownPanel = (panel: Panel, index: number) => [
			heading(m.panelNumber({ number: index + 1 })),
			// The same text as the canvas's boxes, as editable lines (REQ-019, REQ-020, REQ-022).
			PanelText(h, { key: `panel-text-${panel.id}`, props: { comic, panelId: panel.id } }),
			h.div.class(styles.actions).children(
				h.a
					.class(kit.button)
					.attr('href', AppRoute.Panel.href({ params: { comicId: comic.id, panelId: panel.id } }))
					.children(m.openPanel()),
				moveMenu(h, {
					pages,
					panelId: panel.id,
					number: index + 1,
					open: model.moveOpen,
					classes: {
						root: styles.moveMenu,
						trigger: kit.button,
						positioner: styles.movePositioner,
						popup: kit.popup,
						item: kit.item,
					},
					onOpen: () => PageModeMessage.OpenedMove(),
					onClose: () => PageModeMessage.ClosedMove(),
					onPick: (value) => PageModeMessage.PickedMove({ value }),
				}),
			),
		];

		const inspector = h.aside
			.class(styles.inspector)
			.attrs({
				'aria-labelledby': 'page-mode-inspector',
				...(selected === undefined ? {} : { 'data-picked': '' }),
			})
			.children(
				selected === undefined
					? null
					: h.button
							.class(styles.sheetClose)
							.attr('type', 'button')
							.on('click', PageModeMessage.ClosedInspector())
							.children(m.close()),
				...(selected === undefined
					? [heading(m.inspectorPanel()), h.p.children(m.selectPanelHint())]
					: shownPanel(selected.panel, selected.index)),
			);

		/** On a narrow screen the strip is Previous and Next, with where this page is. */
		const step = (to: number, label: string, glyph: string) =>
			to < 1 || to > pages.length
				? null
				: h.a
						.class(styles.stepLink)
						.attrs({
							href: AppRoute.Page.href({
								params: { comicId: comic.id, page: to },
								search: { mode: 'edit' },
							}),
							rel: to < number ? 'prev' : 'next',
						})
						.children(
							glyph === '‹' ? h.span.attr('aria-hidden', 'true').children(glyph) : null,
							label,
							glyph === '›' ? h.span.attr('aria-hidden', 'true').children(glyph) : null,
						);
		const steps = h.div
			.class(styles.steps)
			.children(
				step(number - 1, m.previousPage(), '‹'),
				h.span.class(styles.stepAt).children(m.pageOfTotal({ number, count: pages.length })),
				step(number + 1, m.nextPage(), '›'),
			);

		const strip = h.nav
			.class(styles.strip)
			.attr('aria-label', m.pageStrip())
			.children(
				steps,
				h.ol.class(styles.stripList).children(
					pages.map((_, at) =>
						h.li.key(String(at)).children(
							h.a
								.class(styles.stripLink)
								.attr(
									'href',
									AppRoute.Page.href({
										params: { comicId: comic.id, page: at + 1 },
										search: { mode: 'edit' },
									}),
								)
								.attrs(at + 1 === number ? { 'aria-current': 'page' } : {})
								.children(m.pageNumber({ number: at + 1 })),
						),
					),
				),
			);

		// A change that wasn't kept says so until the next one (forms.md, "Loading and errors").
		const failure =
			model.failed === null
				? null
				: h.p.class(styles.error).attr('role', 'alert').children(FAILED_WORDS[model.failed]());

		return h.div.class(styles.root).children(
			h.div.class(styles.topBar).children(
				h.a
					.class(kit.button)
					.attr('href', AppRoute.Comic.href({ params: { comicId: comic.id } }))
					.children(m.backToStoryboard()),
				h.h1.class(styles.title).children(m.pageNumber({ number })),
				// Only an empty page can go, so no panel is lost with it (REQ-593-8).
				h.button
					.class(kit.button)
					.ref(DeletePageButton)
					.attrs({ type: 'button', 'aria-label': m.deletePageNumber({ number }) })
					.disabled(!isEmptyPage(saved))
					.on('click', PageModeMessage.AskedDeletePage())
					.children(m.deletePage()),
			),
			h.div
				.class(styles.toolbar)
				.children(
					h.div
						.class(styles.tool)
						.children(h.span.class(styles.toolLabel).children(m.layout()), picker),
					h.div
						.class(styles.tool)
						.children(h.span.class(styles.toolLabel).children(m.previewAs()), previewPicker),
					misfitNote(h, comic, shown.layout, styles.misfit),
				),
			h.div.class(styles.regions).children(
				strip,
				h.div.class(styles.canvasColumn).children(
					canvas,
					// The selected panel's image, with Generate and its drawer, docked under the
					// canvas (REQ-015, REQ-301). One instance, so moving between panels keeps a
					// request running, as in the workspace.
					h.section
						.class(styles.dock)
						.attrs(
							selected === undefined
								? { hidden: '' }
								: {
										'aria-label': m.panelImageDock({ number: selected.index + 1 }),
									},
						)
						.children(h.slots.panelImage),
				),
				inspector,
			),
			failure,
			confirmDialog(h, {
				open: model.deletingPage,
				title: m.deletePageTitle({ number }),
				description: m.deletePageDescription(),
				confirm: m.deletePage(),
				onCancel: () => PageModeMessage.CancelledDeletePage(),
				onConfirm: PageModeMessage.ConfirmedDeletePage(),
			}),
		);
	},
});

export const PageMode = PageModeNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			SetPageLayout.layer,
			MovePanel.layer,
			ChangePanelText.layer,
			CreatePanel.layer,
			AddWrittenPanel.layer,
		),
	),
);
