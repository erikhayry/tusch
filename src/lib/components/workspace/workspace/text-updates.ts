// Text edited on the canvas, and Undo and Redo of it (#808).
import { Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { RestoreText } from '#lib/features/comics/client/restore-text.ts';
import type { TextState } from '#lib/features/comics/contracts/restore-text.ts';
import {
	type Direction,
	nextStep,
	panelTextStep,
	recorded,
	sameState,
	type TextHistorySchema,
} from '#lib/features/comics/client/text-history.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import { type PanelTextKind, PanelTextSchema } from '#lib/features/panels/contracts/panel-text.ts';
import { CanvasBoxField, canvasBoxRef } from '../canvas-refs';
import { WorkspaceDef } from './model';
import { WorkspaceMessage } from './messages';
import { REDRAWN } from './panel-updates';

/** `states` without one that holds the same data as `state`. */
export const withoutState = (states: ReadonlyArray<TextState>, state: TextState) => {
	const at = states.findIndex((each) => sameState(each, state));
	return at < 0 ? states : states.toSpliced(at, 1);
};

/** The history once a step that couldn't be taken is dropped from where it was put. */
const withoutLast = (history: typeof TextHistorySchema.Type, direction: Direction) =>
	direction === 'undo'
		? { ...history, redo: history.redo.slice(0, -1) }
		: { ...history, undo: history.undo.slice(0, -1) };

const focusBox = (edit: { panelId: string; kind: PanelTextKind; index: number }) =>
	HtmlCommand.focus(canvasBoxRef(edit.panelId, edit.kind, edit.index), () => Component.noop);

/** Text edited on the canvas, and Undo and Redo of it (#808). */
export const textUpdates = {
	// A box on the canvas opens its text in place (#800, REQ-019, REQ-020).
	StartedBoxEdit: WorkspaceDef.update('StartedBoxEdit', ($, { panelId, kind, index }) => {
		const panel = $.props.comic.panels.find(({ id }) => id === panelId);
		const text = kind === 'caption' ? panel?.captions[index] : panel?.dialogue[index]?.text;
		return text === undefined || $.model.boxSaving
			? $.model
			: $.evolve({
					boxEdit: () => ({ panelId, kind, index, text, empty: false }),
					inking: (inking) => ({ ...inking, inked: null }),
					boxFailed: false,
				}).run(HtmlCommand.focus(CanvasBoxField, () => Component.noop));
	}),
	ChangedBoxEdit: WorkspaceDef.update('ChangedBoxEdit', ($, { text }) =>
		$.evolve({ boxEdit: (edit) => edit && { ...edit, text, empty: false } }),
	),
	CancelledBoxEdit: WorkspaceDef.update('CancelledBoxEdit', ($) => {
		const edit = $.model.boxEdit;
		return edit === null ? $.model : $.evolve({ boxEdit: () => null }).run(focusBox(edit));
	}),
	// One edit, one write; an empty box is refused where it is typed.
	SubmittedBoxEdit: WorkspaceDef.update('SubmittedBoxEdit', ($) => {
		const edit = $.model.boxEdit;
		if (edit === null || $.model.boxSaving) {
			return $.model;
		}
		const text = Schema.decodeUnknownOption(PanelTextSchema)(edit.text);
		if (text._tag === 'None') {
			return $.evolve({ boxEdit: () => ({ ...edit, empty: true }) });
		}
		const change = {
			_tag: 'Edit',
			kind: edit.kind,
			index: edit.index,
			text: text.value,
		} as const;
		// The text as it was, taken before the write, is what Undo puts back (#808).
		const step = panelTextStep($.props.comic, edit.panelId, change);
		return $.evolve({ boxSaving: true, boxFailed: false }).run(
			ChangePanelText.make({ comicId: $.props.comic.id, panelId: edit.panelId, change }).pipe(
				Command.match({
					onSuccess: () => WorkspaceMessage.KeptBoxEdit({ step }),
					onFailure: () => WorkspaceMessage.FailedBoxEdit(),
				}),
				Command.afterRefetch(REDRAWN),
			),
		);
	}),
	// Focus goes back to the box, which now shows the new text.
	RecordedStep: WorkspaceDef.update('RecordedStep', ($, { step }) =>
		$.evolve({ history: (history) => recorded(history, step), said: () => null }),
	),
	// The history moves at once, so a quick second press takes the next step; the writes run
	// one after another, in the order pressed (RestoreText's queue).
	PressedStep: WorkspaceDef.update('PressedStep', ($, { direction }) => {
		const next = nextStep($.model.history, $.props.comic, direction);
		if (next === null) {
			return $.model;
		}
		return $.evolve({
			history: () => next.history,
			said: () => null,
			expecting: (states) => [...states, next.state],
		}).run(
			RestoreText.make({ comicId: $.props.comic.id, state: next.state }).pipe(
				Command.match({
					onSuccess: () => WorkspaceMessage.TookStep({ direction, step: next.step }),
					onFailure: () => WorkspaceMessage.FailedStep({ direction, state: next.state }),
				}),
				Command.afterRefetch(REDRAWN),
			),
		);
	}),
	TookStep: WorkspaceDef.update('TookStep', ($, { direction, step }) =>
		$.evolve({
			said: () => ({ direction, step }),
			// What was picked here would hide what Undo or Redo put back.
			looksRestored: (count) => (step.before._tag === 'Looks' ? count + 1 : count),
			pickedFormat: (picked) => (step.before._tag === 'ImageFormat' ? null : picked),
			formatStatus: (status) => (step.before._tag === 'ImageFormat' ? null : status),
			expecting: (states) => withoutState(states, direction === 'undo' ? step.before : step.after),
		}),
	),
	// The step couldn't be taken, as its panel is gone: it is dropped.
	FailedStep: WorkspaceDef.update('FailedStep', ($, { direction, state }) =>
		$.evolve({
			history: (history) => withoutLast(history, direction),
			expecting: (states) => withoutState(states, state),
		}),
	),
	KeptBoxEdit: WorkspaceDef.update('KeptBoxEdit', ($, { step }) => {
		const edit = $.model.boxEdit;
		const done = $.evolve({
			boxEdit: () => null,
			boxSaving: false,
			history: (history) => recorded(history, step),
			said: () => null,
		});
		return edit === null ? done : done.run(focusBox(edit));
	}),
	// What was typed stays, to try again.
	FailedBoxEdit: WorkspaceDef.update('FailedBoxEdit', ($) =>
		$.evolve({ boxSaving: false, boxFailed: true }),
	),
};
