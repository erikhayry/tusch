// Editing, moving and removing the texts, and adding new ones.
import { Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import { SuggestTexts } from '#lib/features/panels/client/suggest-texts.ts';
import { panelTextStep } from '#lib/features/comics/client/text-history.ts';
import {
	type PanelTextChange,
	PanelTextSchema,
} from '#lib/features/panels/contracts/panel-text.ts';
import type { Comic } from '#lib/types/comic.ts';
import {
	NO_LINE,
	PanelTextDef,
	PanelTextEvents,
	PanelTextMessage,
	type PanelTextModel,
} from './model';
import { EditField, SceneField, buttonRef, countOf, focus, focusAfter } from './focus';

/** Keeps one edit, unless one is being kept; focus moves once it is. */
export const keep = (
	$: { model: PanelTextModel; props: { comic: Comic; panelId: string } },
	change: PanelTextChange,
) => {
	const panel = $.props.comic.panels.find(({ id }) => id === $.props.panelId);
	const target = focusAfter(panel && 'kind' in change ? countOf(panel, change.kind) : 0, change);
	// The text as it was, taken before the write, is what Undo puts back.
	const step = panelTextStep($.props.comic, $.props.panelId, change);
	return ChangePanelText.make({
		comicId: $.props.comic.id,
		panelId: $.props.panelId,
		change,
	}).pipe(
		Command.match({
			onSuccess: () => PanelTextMessage.Kept({ focus: target, step }),
			onFailure: () => PanelTextMessage.FailedChange(),
		}),
		// The comic has the edit before focus moves to where it leaves things.
		Command.afterRefetch('10 seconds'),
	);
};

/** A text that moves or goes takes what was asked about it along (#887). */
const stopAsking = ({ suggesting }: PanelTextModel) =>
	suggesting === null ? [] : [Command.interrupt(SuggestTexts)];

/** Editing, moving and removing a text that is there. */
export const textEdits = {
	StartedEdit: PanelTextDef.update('StartedEdit', ($, { kind, index }) => {
		const panel = $.props.comic.panels.find(({ id }) => id === $.props.panelId);
		const text = kind === 'caption' ? panel?.captions[index] : panel?.dialogue[index]?.text;
		if ($.model.saving || text === undefined) {
			return $.model;
		}
		return $.evolve({ editing: () => ({ kind, index, text, empty: false }) }).run(
			HtmlCommand.focus(EditField, () => Component.noop),
		);
	}),
	ChangedEdit: PanelTextDef.update('ChangedEdit', ($, { text }) =>
		$.evolve({ editing: (editing) => editing && { ...editing, text, empty: false } }),
	),
	CancelledEdit: PanelTextDef.update('CancelledEdit', ($) => {
		const editing = $.model.editing;
		return editing
			? $.evolve({ editing: () => null }).run(
					HtmlCommand.focus(buttonRef(editing.kind, 'edit', editing.index), () => Component.noop),
				)
			: $.model;
	}),
	SubmittedEdit: PanelTextDef.update('SubmittedEdit', ($) => {
		const editing = $.model.editing;
		if (editing === null || $.model.saving) {
			return $.model;
		}
		const text = Schema.decodeUnknownOption(PanelTextSchema)(editing.text);
		if (text._tag === 'None') {
			return $.evolve({ editing: () => ({ ...editing, empty: true }) });
		}
		return $.evolve({ saving: () => true, failed: () => false }).run(
			keep($, { _tag: 'Edit', kind: editing.kind, index: editing.index, text: text.value }),
		);
	}),
	Removed: PanelTextDef.update('Removed', ($, { kind, index }) =>
		$.model.saving
			? $.model
			: $.evolve({
					saving: () => true,
					failed: () => false,
					editing: () => null,
					suggesting: () => null,
				}).run(...stopAsking($.model), keep($, { _tag: 'Remove', kind, index })),
	),
	Moved: PanelTextDef.update('Moved', ($, { kind, index, by }) =>
		$.model.saving
			? $.model
			: $.evolve({
					saving: () => true,
					failed: () => false,
					editing: () => null,
					suggesting: () => null,
				}).run(...stopAsking($.model), keep($, { _tag: 'Move', kind, index, by })),
	),
	Kept: PanelTextDef.update('Kept', ($, { focus: target, step }) => {
		const done = $.evolve({
			saving: () => false,
			editing: () => null,
			...(target._tag === 'NewCaption' ? { newCaption: () => '' } : {}),
			// The speaker stays picked, for the next line of the same conversation.
			...(target._tag === 'NewLine'
				? { newLine: (line) => ({ ...NO_LINE, characterId: line.characterId }) }
				: {}),
			...(target._tag === 'Scene' ? { scene: () => null } : {}),
		});
		const command = focus(target);
		const told = step === null ? done : done.emit(PanelTextEvents.Changed({ step }));
		return command ? told.run(command) : told;
	}),
	FailedChange: PanelTextDef.update('FailedChange', ($) =>
		$.evolve({ saving: () => false, failed: () => true }),
	),
};

/** A new caption, a new line and a changed scene. */
export const newTexts = {
	ChangedNewCaption: PanelTextDef.update('ChangedNewCaption', ($, { text }) =>
		$.evolve({ newCaption: () => text, newCaptionEmpty: () => false }),
	),
	SubmittedNewCaption: PanelTextDef.update('SubmittedNewCaption', ($) => {
		if ($.model.saving) {
			return $.model;
		}
		const text = Schema.decodeUnknownOption(PanelTextSchema)($.model.newCaption);
		if (text._tag === 'None') {
			return $.evolve({ newCaptionEmpty: () => true });
		}
		return $.evolve({ saving: () => true, failed: () => false }).run(
			keep($, { _tag: 'AddCaption', text: text.value }),
		);
	}),
	OpenedSpeakers: PanelTextDef.update('OpenedSpeakers', ($) =>
		$.evolve({ speakersOpen: () => true }),
	),
	ClosedSpeakers: PanelTextDef.update('ClosedSpeakers', ($) =>
		$.evolve({ speakersOpen: () => false }),
	),
	PickedSpeaker: PanelTextDef.update('PickedSpeaker', ($, { characterId }) =>
		$.evolve({
			speakersOpen: () => false,
			newLine: (line) => ({ ...line, characterId, noSpeaker: false }),
		}),
	),
	ChangedNewLine: PanelTextDef.update('ChangedNewLine', ($, { text }) =>
		$.evolve({ newLine: (line) => ({ ...line, text, empty: false }) }),
	),
	SubmittedNewLine: PanelTextDef.update('SubmittedNewLine', ($) => {
		const { characterId, text: typed } = $.model.newLine;
		if ($.model.saving) {
			return $.model;
		}
		const text = Schema.decodeUnknownOption(PanelTextSchema)(typed);
		const speaker = $.props.comic.characters.some(({ id }) => id === characterId);
		if (text._tag === 'None' || characterId === null || !speaker) {
			return $.evolve({
				newLine: (line) => ({ ...line, noSpeaker: !speaker, empty: text._tag === 'None' }),
			});
		}
		return $.evolve({ saving: () => true, failed: () => false }).run(
			keep($, { _tag: 'AddLine', characterId, text: text.value }),
		);
	}),
	// The field holds the stored scene until it is changed (#801).
	ChangedScene: PanelTextDef.update('ChangedScene', ($, { text }) =>
		$.evolve({ scene: () => ({ text, empty: false }) }),
	),
	CancelledScene: PanelTextDef.update('CancelledScene', ($) =>
		$.evolve({ scene: () => null }).run(HtmlCommand.focus(SceneField, () => Component.noop)),
	),
	SubmittedScene: PanelTextDef.update('SubmittedScene', ($) => {
		const { scene } = $.model;
		if (scene === null || $.model.saving) {
			return $.model;
		}
		const text = Schema.decodeUnknownOption(PanelTextSchema)(scene.text);
		return text._tag === 'None'
			? $.evolve({ scene: () => ({ ...scene, empty: true }) })
			: $.evolve({ saving: () => true, failed: () => false }).run(
					keep($, { _tag: 'SetScene', text: text.value }),
				);
	}),
};
