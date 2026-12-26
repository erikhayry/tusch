// Undo and Redo in the editor: the text and the title (#808), the pages, the looks and the image
// format (#809). The editor keeps the history in its Model while the comic is open: each step is
// the data before and after one change, so undoing it is one domain command that puts the
// "before" back, in one write (docs/rules/forms.md). No step makes or removes an image.
import { Schema } from 'effect';
import type { PanelTextChange } from '#lib/features/panels/contracts/panel-text.ts';
import { type TextState, TextStateSchema } from '#lib/features/comics/contracts/restore-text.ts';
import {
	BoxLooksSchema,
	type Comic,
	type ComicPage,
	ComicPageSchema,
	type Panel,
} from '#lib/types/comic.ts';
import { applyPanelTextChange } from './panel-commands';
import { pagesOf } from './comic-pages';

/** What a step changed, for "Undid: caption of panel 1". */
export const TextChangeKindSchema = Schema.Literals([
	'caption',
	'line',
	'scene',
	'title',
	'writer',
	'layout',
	'move',
	'takeOut',
	'looks',
	'imageFormat',
]);
export type TextChangeKind = typeof TextChangeKindSchema.Type;

export const TextStepSchema = Schema.Struct({
	kind: TextChangeKindSchema,
	before: TextStateSchema,
	after: TextStateSchema,
	/** The page of a layout, or the panel moved, by its number when it changed. */
	number: Schema.optionalKey(Schema.Number),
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

/**
 * The step that gives a panel new text in one go, as a fix of the story check does (#886), or
 * `null` when it would change nothing. It is named for the first thing it changes.
 */
export const rewriteStep = (
	panel: Panel,
	text: Pick<Panel, 'captions' | 'dialogue' | 'visualDescription'>,
): TextStep | null => {
	const before = panelState(panel);
	const after = panelState({ ...panel, ...text });
	if (sameState(before, after)) {
		return null;
	}
	const sameWith = (part: Partial<typeof text>) =>
		sameState(before, panelState({ ...panel, ...part }));
	const boxKind = sameWith({ captions: text.captions }) ? 'scene' : 'caption';
	const kind = sameWith({ dialogue: text.dialogue }) ? boxKind : 'line';
	return { kind, before, after };
};

/** The steps whose change is still in `comic`: each panel has the text the step gave it. */
export const stepsInPlace = (steps: ReadonlyArray<TextStep>, comic: Comic) =>
	steps.filter(({ after }) =>
		comic.panels.some(
			(panel) =>
				after._tag === 'Panel' && panel.id === after.panelId && sameState(panelState(panel), after),
		),
	);

/** The step a new title makes. */
export const titleStep = (before: string, after: string): TextStep => ({
	kind: 'title',
	before: { _tag: 'Title', title: before },
	after: { _tag: 'Title', title: after },
});

/** The two states hold the same data. */
export const sameState = Schema.toEquivalence(TextStateSchema);
const samePages = Schema.toEquivalence(Schema.Array(ComicPageSchema));
const sameLooks = Schema.toEquivalence(Schema.NullOr(BoxLooksSchema));

/** Sorts ids by their text, the same way on every browser. */
const byText = (a: string, b: string) => a.localeCompare(b);

/** The panels on `pages`, in their slots or off to the side, sorted to compare. */
const panelsOn = (pages: ReadonlyArray<ComicPage>) =>
	pages
		.flatMap(({ slots, side }) => [...slots.flatMap((id) => (id === null ? [] : [id])), ...side])
		.toSorted(byText);

const sameIds = (a: ReadonlyArray<string>, b: ReadonlyArray<string>) =>
	a.length === b.length && a.every((id, at) => id === b[at]);

/** In a slot of a page, or off to the side ("Not in comic"). */
const inSlot = (pages: ReadonlyArray<ComicPage>, panelId: string) =>
	pages.some(({ slots }) => slots.includes(panelId));

/** What a change to the pages was: a layout, a panel taken out of the comic, or a move. */
const pagesStep = (
	previous: Comic,
	was: ReadonlyArray<ComicPage>,
	now: ReadonlyArray<ComicPage>,
) => {
	const states = {
		before: { _tag: 'Pages', pages: was },
		after: { _tag: 'Pages', pages: now },
	} as const;
	const page = was.findIndex((each, at) => each.layout !== now[at]?.layout);
	if (page >= 0) {
		return { kind: 'layout', ...states, number: page + 1 } as const;
	}
	const ids = previous.panels.map(({ id }) => id);
	if (ids.some((id) => inSlot(was, id) && !inSlot(now, id))) {
		return { kind: 'takeOut', ...states } as const;
	}
	/** "page:slot", with "side" for a panel off to the side of its page. */
	const placeOf = (pages: ReadonlyArray<ComicPage>, id: string) =>
		pages
			.flatMap(({ slots, side }, at) => {
				if (slots.includes(id)) {
					return [`${at}:${slots.indexOf(id)}`];
				}
				return side.includes(id) ? [`${at}:side`] : [];
			})
			.join();
	const moved = ids.findIndex((id) => placeOf(was, id) !== placeOf(now, id));
	return { kind: 'move', ...states, number: moved + 1 } as const;
};

/**
 * The steps a change to the comic made that its own components don't report: its pages, its
 * writer (#1030), the looks of its boxes and its image format (#809). Adding or deleting a panel or a page is no
 * step, as Undo doesn't cover it.
 */
export const comicSteps = (previous: Comic, next: Comic): ReadonlyArray<TextStep> => {
	const was = pagesOf(previous);
	const now = pagesOf(next);
	const samePanels = sameIds(
		previous.panels.map(({ id }) => id).toSorted(byText),
		next.panels.map(({ id }) => id).toSorted(byText),
	);
	const looks = { before: previous.boxLooks ?? null, after: next.boxLooks ?? null };
	const writer = { before: previous.writer ?? '', after: next.writer ?? '' };
	const format = { before: previous.imageFormat ?? null, after: next.imageFormat ?? null };
	return [
		...(samePanels && was.length === now.length && !samePages(was, now)
			? [pagesStep(previous, was, now)]
			: []),
		...(writer.before === writer.after
			? []
			: [
					{
						kind: 'writer',
						before: { _tag: 'Writer', writer: writer.before },
						after: { _tag: 'Writer', writer: writer.after },
					} as const,
				]),
		...(sameLooks(looks.before, looks.after)
			? []
			: [
					{
						kind: 'looks',
						before: { _tag: 'Looks', boxLooks: looks.before },
						after: { _tag: 'Looks', boxLooks: looks.after },
					} as const,
				]),
		...(format.before === format.after
			? []
			: [
					{
						kind: 'imageFormat',
						before: { _tag: 'ImageFormat', imageFormat: format.before },
						after: { _tag: 'ImageFormat', imageFormat: format.after },
					} as const,
				]),
	];
};

/** A new change: it is the next to undo, and nothing undone can be redone after it. */
export const recorded = (history: TextHistory, step: TextStep | null): TextHistory =>
	step === null ? history : { undo: [...history.undo, step], redo: [] };

/**
 * The steps that can still be taken in `comic`: deleting a panel drops the steps that change it,
 * and adding or deleting one drops the steps of the pages, which name every panel.
 */
const live = (steps: ReadonlyArray<TextStep>, comic: Comic) => {
	const ids = comic.panels.map(({ id }) => id).toSorted(byText);
	return steps.filter(({ before }) => {
		switch (before._tag) {
			case 'Panel':
				return ids.includes(before.panelId);
			case 'Pages':
				return sameIds(panelsOn(before.pages), ids);
			default:
				return true;
		}
	});
};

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
