// Adding a panel: the box that asks what happens in it, then its request.
import { Schema } from 'effect';
import { Command } from 'effect/ui';
import type { Popover } from 'effect/ui/kit';
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import { AddWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import { PanelTextSchema } from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import { COVER_ID, type Comic } from '#lib/types/comic.ts';
import { ActivityCard } from '../../activity-card/activity-card';
import { addPanelActivity } from '../add-panel-activity';
import { canvasAnchorId, canvasPageId } from '../selection';
import rowsStyles from '../storyboard.module.css';
import boxStyles from '../box.module.css';
import textStyles from '../text.module.css';
import dialogStyles from '../dialog.module.css';
import type { PartsOf } from '../../kit/parts';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { StoryboardDef, StoryboardMessage, type StoryboardModel } from './model';
import { FocusAddButton, InstructionField, REDRAWN, focusOn, thumbRef } from './focus';
import { Navigation } from './page-updates';

/**
 * Where the add box opens beside on the canvas (#805): the page of the panel the new one goes
 * after, the page of the slot it fills, or the cover when it goes first.
 */
export const addAnchor = (comic: Comic, index: number, place: PanelPlace | undefined) => {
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

/** The add button's name: the empty comic's only one is plain "Add panel" (REQ-445-7). */
const addLabel = (comic: Comic, index: number) => {
	if (comic.panels.length === 0) {
		return m.addPanel();
	}
	return index === 0 ? m.addPanelBefore({ number: 1 }) : m.addPanelAfter({ number: index });
};

/** Whether the user writes a new panel's scene: a written comic, or AI switched off (#1028). */
const byHand = (comic: Comic, ai: boolean) => comic.written === true || !ai;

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

/** The card of the panel being added, where it goes. */
export const addingCard = StoryboardDef.fragment((h, model: StoryboardModel, index: number) =>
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
		: null,
);

/** The box that asks what happens in a new panel. A closed popover has no portal. */
export const addBox = StoryboardDef.fragment(
	(h, model: StoryboardModel, parts: PartsOf<typeof Popover>) => {
		const { comic } = h.props;
		const { adding } = model;
		return parts.portal(h.div)?.children(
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
									.children(
										byHand(comic, h.reads.preferences.ai)
											? m.whatHappens()
											: m.addPanelInstruction(),
									),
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
								h.div.class(dialogStyles.dialogActions).children(
									byHand(comic, h.reads.preferences.ai)
										? h.button.class(kit.button).attr('type', 'submit').children(m.addPanel())
										: h.button
												.class(kit.button)
												.attrs({ type: 'submit', ...usesAi() })
												.children(aiLabel(h, m.addPanel())),
									parts
										.close(h.button.class(kit.button).attr('type', 'button'))
										.children(m.cancel()),
								),
							),
					),
				),
		);
	},
);

/** Adding a panel: the box that asks what happens in it, then its request. */
export const addUpdates = {
	// One new panel at a time: while one is written, the buttons open nothing (REQ-032).
	OpenedAdd: StoryboardDef.update('OpenedAdd', ($, { index, place }) =>
		running($.model)
			? $.model
			: $.evolve({
					adding: () => ({ index, ...(place ? { place } : {}), instruction: '', empty: false }),
				}),
	),
	ClosedAdd: StoryboardDef.update('ClosedAdd', ($) => $.evolve({ adding: () => null })),
	ChangedInstruction: StoryboardDef.update('ChangedInstruction', ($, { text }) =>
		$.evolve({ adding: (adding) => adding && { ...adding, instruction: text, empty: false } }),
	),
	SubmittedAdd: StoryboardDef.update('SubmittedAdd', ($) => {
		const { adding } = $.model;
		if (adding === null || running($.model) || $.model.pagesBusy) {
			return $.model;
		}
		// A written comic's panel, and any while AI is switched off, is the scene the user wrote, added at once (REQ-524-2).
		if (byHand($.props.comic, $.reads.preferences.ai)) {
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
	}),
	// After an AI request, focus goes to the result: the new panel's thumbnail. The new panel
	// is selected too, so the canvas and the right panel show it (#805).
	Added: StoryboardDef.update('Added', ($, { panelId }) =>
		$.evolve({ request: () => null, pagesBusy: false }).run(
			Navigation.Panel.push({ params: { comicId: $.props.comic.id, panelId } }).pipe(
				Command.asNoop,
			),
			focusOn(thumbRef(panelId)),
		),
	),
	FailedWritten: StoryboardDef.update('FailedWritten', ($) =>
		$.evolve({ pagesBusy: false, pagesFailed: true }),
	),
	Failed: StoryboardDef.update('Failed', ($, { reason, details }) =>
		$.evolve({ request: (request) => request && { ...request, failure: { reason, details } } }),
	),
	Cancelled: StoryboardDef.update('Cancelled', ($) =>
		$.evolve({ request: () => null }).run(Command.interrupt(CreatePanel), FocusAddButton.make({})),
	),
	TriedAgain: StoryboardDef.update('TriedAgain', ($) => {
		const { request } = $.model;
		if (request === null || running($.model)) {
			return $.model;
		}
		return $.evolve({ request: () => ({ ...request, failure: null }), runs: (n) => n + 1 }).run(
			requestPanel($.props.comic.id, request),
		);
	}),
	// The popup opens again with what was asked (REQ-449-3).
	ClosedFailure: StoryboardDef.update('ClosedFailure', ($) => {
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
	}),
};
