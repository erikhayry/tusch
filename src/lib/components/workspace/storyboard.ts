import { Layer, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Dialog, Tooltip } from 'effect/ui/kit';
import {
	type GenerationFailureReason,
	GenerationFailureReasonSchema,
} from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, ComicSchema } from '#lib/types/comic.ts';
import { ActivityCard } from '../activity-card/activity-card';
import { FAILURES } from '../activity-card/failures';
import { PreferencesNoDeps } from '../preferences/preferences';
import { StoredImage } from '../stored-image/stored-image';
import { ScrollIntoView } from './scroll-into-view';
import { hrefOf, type Selection, SelectionSchema, shownVariant } from './selection';
import styles from './workspace.module.css';

/** What a storyboard thumbnail is for: the cover, or a panel by id. */
const COVER = 'cover';

/** Asks the storyboard to focus a thumbnail; `seq` makes each ask new (REQ-225-4). */
export const StoryboardFocusSchema = Schema.Struct({ target: Schema.String, seq: Schema.Number });

/** A new panel being written at `index`: running, or failed with why. */
const RequestSchema = Schema.Struct({
	index: Schema.Number,
	instruction: Schema.String,
	failure: Schema.NullOr(
		Schema.Struct({ reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) }),
	),
});

const StoryboardModel = Schema.Struct({
	/** The add-panel popup, open for the place a panel goes, with what is typed. */
	adding: Schema.NullOr(Schema.Struct({ index: Schema.Number, instruction: Schema.String })),
	/** The add button whose tooltip shows, by the place it adds at. */
	tip: Schema.NullOr(Schema.Number),
	request: Schema.NullOr(RequestSchema),
	/** Counts requests, so each card starts its clock at 0:00. */
	runs: Schema.Number,
});
type StoryboardModel = typeof StoryboardModel.Type;

export const StoryboardMessage = UiSchema.TaggedEnum({
	OpenedAdd: { index: Schema.Number },
	ClosedAdd: {},
	ChangedInstruction: { text: Schema.String },
	SubmittedAdd: {},
	Added: { panelId: Schema.String },
	Failed: { reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) },
	Cancelled: {},
	TriedAgain: {},
	ClosedFailure: {},
	ShowedTip: { index: Schema.NullOr(Schema.Number) },
	AskedFocus: { target: Schema.String },
});
type StoryboardMessage = typeof StoryboardMessage.Type;

/** The add button at a place: before panel 1 is place 0, after panel n is place n. */
const addId = (index: number) => `add-panel-${index}`;
const indexOfAdd = (id: string | null) => {
	const index = Number(id?.replace('add-panel-', '') ?? Number.NaN);
	return Number.isInteger(index) ? index : null;
};
const addRef = (index: number) => Html.ref(`Storyboard.${addId(index)}`, 'button');
const thumbRef = (target: string) => Html.ref(`Storyboard.thumb-${target}`, 'a');
const InstructionField = Html.ref('Storyboard.instruction', 'textarea');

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
	{ index, instruction }: { index: number; instruction: string },
) =>
	CreatePanel.make({ comicId, index, instruction }).pipe(
		Command.match({
			onSuccess: ({ panelId }) => StoryboardMessage.Added({ panelId }),
			onFailure: ({ reason, details }) => StoryboardMessage.Failed({ reason, details }),
		}),
		// The new panel is in the comic before the card goes, so focus can move to it.
		Command.afterRefetch('10 seconds'),
	);

const failureText = (reason: GenerationFailureReason) => FAILURES[reason];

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
	}),
	model: StoryboardModel,
	message: StoryboardMessage,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	onPropsChange: (props, previous) =>
		props.focus !== null && props.focus.seq !== previous.focus?.seq
			? StoryboardMessage.AskedFocus({ target: props.focus.target })
			: undefined,
	init: (): StoryboardModel => ({ adding: null, tip: null, request: null, runs: 0 }),
	update: {
		// One new panel at a time: while one is written, the buttons open nothing (REQ-032).
		OpenedAdd: ($, { index }) =>
			running($.model)
				? $.model
				: $.evolve({ adding: () => ({ index, instruction: '' }), tip: () => null }),
		ClosedAdd: ($) => $.evolve({ adding: () => null }),
		ChangedInstruction: ($, { text }) =>
			$.evolve({ adding: (adding) => adding && { ...adding, instruction: text } }),
		SubmittedAdd: ($) => {
			const { adding } = $.model;
			if (adding === null || running($.model)) {
				return $.model;
			}
			return $.evolve({
				adding: () => null,
				request: () => ({ ...adding, failure: null }),
				runs: (n) => n + 1,
			}).run(requestPanel($.props.comic.id, adding));
		},
		// After an AI request, focus goes to the result: the new panel's thumbnail.
		Added: ($, { panelId }) => $.evolve({ request: () => null }).run(focusOn(thumbRef(panelId))),
		Failed: ($, { reason, details }) =>
			$.evolve({ request: (request) => request && { ...request, failure: { reason, details } } }),
		Cancelled: ($) => {
			const index = $.model.request?.index ?? 0;
			return $.evolve({ request: () => null }).run(
				Command.interrupt(CreatePanel),
				focusOn(addRef(index)),
			);
		},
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
						adding: () => ({ index: request.index, instruction: request.instruction }),
					});
		},
		ShowedTip: ($, { index }) => $.evolve({ tip: () => index }),
		AskedFocus: ($, { target }) => $.run(focusOn(thumbRef(target))),
	},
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

		const words = model.request?.failure ? failureText(model.request.failure.reason) : null;
		const card = (index: number) =>
			model.request?.index === index
				? h.li
						.key(`adding-${model.runs}`)
						.class(styles.addingSlot)
						.children(
							ActivityCard(h, {
								key: `add-panel-${model.runs}-${model.request.failure ? 'failed' : 'running'}`,
								props: {
									activity:
										model.request.failure && words
											? {
													_tag: 'Failed',
													title: m.generationFailedPanelTitle(),
													message: words.message(),
													nextStep: words.next(),
													details: model.request.failure.details,
												}
											: {
													_tag: 'Running',
													description: m.addingPanel(),
													announcement: m.addingPanelAnnouncement(),
													note: m.stayInComic(),
													notify: false,
												},
								},
								onEmit: {
									Cancelled: () => StoryboardMessage.Cancelled(),
									TriedAgain: () => StoryboardMessage.TriedAgain(),
									Closed: () => StoryboardMessage.ClosedFailure(),
								},
							}),
						)
				: null;

		return Dialog(h, {
			props: {
				open: model.adding !== null,
				triggerId: model.adding === null ? null : addId(model.adding.index),
			},
			onEmit: {
				RequestedOpen: ({ triggerId }) => {
					const index = indexOfAdd(triggerId);
					return index === null ? undefined : StoryboardMessage.OpenedAdd({ index });
				},
				RequestedClose: () => StoryboardMessage.ClosedAdd(),
				Settled: () => undefined,
			},
			view: (dialog) => {
				// An icon button with its name in a tooltip (docs/rules/styling.md, "Feedback").
				const addButton = (index: number) => {
					const label = addLabel(comic, index);
					return h.li
						.key(addId(index))
						.class(styles.addRow)
						.children(
							Tooltip(h, {
								props: { open: model.tip === index, delay: 300 },
								onEmit: {
									RequestedOpen: () => StoryboardMessage.ShowedTip({ index }),
									RequestedClose: () => StoryboardMessage.ShowedTip({ index: null }),
								},
								view: (tip) =>
									h.span.class(styles.addHost).children(
										tip
											.trigger(
												dialog.trigger(
													h.button
														.class(styles.add)
														.ref(addRef(index))
														.attrs({ id: addId(index), type: 'button', 'aria-label': label }),
												),
											)
											.children(h.span.attr('aria-hidden', 'true').children('+')),
										tip
											.positioner(h.div.class(styles.tipPositioner))
											.children(tip.popup(h.div.class(styles.tip)).children(label)),
									),
							}),
						);
				};

				const adding = model.adding;
				const popup = dialog.portal(h.div)?.children(
					dialog.backdrop(h.div.class(styles.sheetBackdrop)),
					dialog.viewport(h.div.class(styles.dialogViewport)).children(
						dialog.popup(h.div.class(styles.dialog)).children(
							dialog
								.title(h.h2.class(styles.heading))
								.children(adding ? addLabel(comic, adding.index) : ''),
							h.form
								.class(styles.dialogForm)
								.attr('novalidate', '')
								.on('submit', StoryboardMessage.SubmittedAdd())
								.children(
									h.label
										.class(styles.label)
										.attr('for', 'add-panel-instruction')
										.children(m.addPanelInstruction()),
									dialog.initialFocus(
										h.textarea
											.class(styles.textarea)
											.ref(InstructionField)
											.attrs({ id: 'add-panel-instruction', rows: '3' })
											.value(adding?.instruction ?? '')
											.on('input', ({ value }) =>
												StoryboardMessage.ChangedInstruction({ text: value }),
											),
									),
									h.div
										.class(styles.dialogActions)
										.children(
											h.button.class(styles.button).attr('type', 'submit').children(m.addPanel()),
											dialog
												.close(h.button.class(styles.button).attr('type', 'button'))
												.children(m.cancel()),
										),
								),
						),
					),
				);

				return h.nav
					.class(styles.storyboard)
					.attr('aria-labelledby', 'workspace-storyboard')
					.children(
						h.h2.class(styles.heading).attr('id', 'workspace-storyboard').children(m.storyboard()),
						h.ol.class(styles.slots).children(
							h.li
								.key(COVER)
								.children(
									link({ _tag: 'Cover' }, COVER, selection._tag === 'Cover').children(
										thumbnail(comic.cover, m.cover()),
										h.span.class(styles.slotLabel).children(m.cover()),
									),
								),
							card(0),
							addButton(0),
							comic.panels.flatMap((panel, index) => [
								h.li
									.key(panel.id)
									.children(
										link(
											{ _tag: 'Panel', panelId: panel.id },
											panel.id,
											selection._tag === 'Panel' && selection.panelId === panel.id,
										).children(
											thumbnail(panel.image, String(index + 1)),
											h.span.class(styles.slotLabel).children(m.panelNumber({ number: index + 1 })),
											h.span.class(styles.slotTitle).children(panel.editorialTitle),
											drawing === panel.id
												? h.span.class(styles.badge).children(m.drawingNow())
												: null,
										),
									),
								card(index + 1),
								addButton(index + 1),
							]),
						),
						popup,
						// The cast as a strip under the panels; each opens its character.
						h.h3.class(styles.subheading).attr('id', 'workspace-cast').children(m.inspectorCast()),
						h.ul
							.class(styles.cast)
							.attr('aria-labelledby', 'workspace-cast')
							.children(
								comic.characters.map((each) =>
									h.li.key(each.id).children(
										h.a
											.class(styles.castLink)
											.attr('href', hrefOf(comic.id, { _tag: 'Character', characterId: each.id }))
											.attrs(
												selection._tag === 'Character' && selection.characterId === each.id
													? { 'aria-current': 'page' }
													: {},
											)
											.children(each.name),
									),
								),
							),
					);
			},
		});
	},
});

export const Storyboard = StoryboardNoDeps.pipe(
	Component.provide(Layer.mergeAll(CreatePanel.layer)),
);
