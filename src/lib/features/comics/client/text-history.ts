// Undo and Redo for a comic's text and title (#808). The editor keeps the history in its Model
// while the comic is open: each step is the text before and after one change, so undoing it is
// one domain command that puts the "before" back, in one write (docs/rules/forms.md).
import { Schema } from 'effect';
import type { PanelTextChange } from '#lib/features/panels/contracts/panel-text.ts';
import { type TextState, TextStateSchema } from '#lib/features/comics/contracts/restore-text.ts';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { applyPanelTextChange } from './comic-commands';

/** What a step changed, for "Undid: caption of panel 1". */
export const TextChangeKindSchema = Schema.Literals(['caption', 'line', 'scene', 'title']);
export type TextChangeKind = typeof TextChangeKindSchema.Type;

export const TextStepSchema = Schema.Struct({
	kind: TextChangeKindSchema,
	before: TextStateSchema,
	after: TextStateSchema,
});
export type TextStep = typeof TextStepSchema.Type;

/** The steps to undo, the last one first, and the ones undone, to redo. */
export const TextHistorySchema = Schema.Struct({
	undo: Schema.Array(TextStepSchema),
	redo: Schema.Array(TextStepSchema),
});
export type TextHistory = typeof TextHistorySchema.Type;

export const EMPTY_HISTORY: TextHistory = { undo: [], redo: [] };

const panelState = (panel: Panel): TextState => ({
	_tag: 'Panel',
	panelId: panel.id,
	captions: panel.captions,
	dialogue: panel.dialogue,
	visualDescription: panel.visualDescription,
});

const kindOf = (change: PanelTextChange): TextChangeKind => {
	switch (change._tag) {
		case 'AddCaption':
			return 'caption';
		case 'AddLine':
			return 'line';
		case 'SetScene':
			return 'scene';
		default:
			return change.kind;
	}
};

/** The step one edit to a panel's text makes, or `null` when it would change nothing. */
export const panelTextStep = (
	comic: Comic,
	panelId: string,
	change: PanelTextChange,
): TextStep | null => {
	const panel = comic.panels.find(({ id }) => id === panelId);
	const next = panel && applyPanelTextChange(panel, change);
	if (!panel || !next) {
		return null;
	}
	const step = { kind: kindOf(change), before: panelState(panel), after: panelState(next) };
	return sameState(step.before, step.after) ? null : step;
};

/** The step a new title makes. */
export const titleStep = (before: string, after: string): TextStep => ({
	kind: 'title',
	before: { _tag: 'Title', title: before },
	after: { _tag: 'Title', title: after },
});

const sameState = Schema.toEquivalence(TextStateSchema);

/** A new change: it is the next to undo, and nothing undone can be redone after it. */
export const recorded = (history: TextHistory, step: TextStep | null): TextHistory =>
	step === null ? history : { undo: [...history.undo, step], redo: [] };

/** The steps whose panel is still in the comic: deleting a panel drops the steps that change it. */
const live = (steps: ReadonlyArray<TextStep>, comic: Comic) =>
	steps.filter(
		({ before }) => before._tag === 'Title' || comic.panels.some(({ id }) => id === before.panelId),
	);

/** The history with only the steps that can still be made, in `comic`. */
export const liveHistory = (history: TextHistory, comic: Comic): TextHistory => ({
	undo: live(history.undo, comic),
	redo: live(history.redo, comic),
});

/** Which way a step is taken. */
export const DirectionSchema = Schema.Literals(['undo', 'redo']);
export type Direction = typeof DirectionSchema.Type;

/**
 * The next step to take one way, with the history once it is taken, or `null` when there is
 * none. Undo puts its "before" back and makes it the next to redo; Redo the other way round.
 */
export const nextStep = (history: TextHistory, comic: Comic, direction: Direction) => {
	const { undo, redo } = liveHistory(history, comic);
	const from = direction === 'undo' ? undo : redo;
	const step = from.at(-1);
	if (step === undefined) {
		return null;
	}
	const rest = from.slice(0, -1);
	return {
		step,
		state: direction === 'undo' ? step.before : step.after,
		history:
			direction === 'undo'
				? { undo: rest, redo: [...redo, step] }
				: { undo: [...undo, step], redo: rest },
	};
};
