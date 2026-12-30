// The lines and boxes of words.
import { Schema } from 'effect';
import { Command } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import {
	type PanelTextChange,
	PanelTextChangeSchema,
} from '#lib/features/panels/contracts/panel-text.ts';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { type FocusAfter, KidsPanelDef, KidsPanelMessage, castOf, placeOf, noop } from './model';

export const AddSpeechButton = Html.ref('KidsPanel.addSpeech', 'button');
export const SpeechField = Html.ref('KidsPanel.speech', 'input');
export const AddBoxButton = Html.ref('KidsPanel.addBox', 'button');
export const BoxField = Html.ref('KidsPanel.box', 'input');
export const SpeechHeading = Html.ref('KidsPanel.speechHeading', 'h2');

/** Who says a new line at first: the first character in the panel, else the comic's first. */
const firstSpeaker = (comic: Comic, panel: Panel) =>
	(castOf(comic, panel)[0] ?? comic.characters[0])?.id ?? null;

export const focusAfter = (focus: FocusAfter) => {
	switch (focus) {
		case 'addSpeech':
			return HtmlCommand.focus(AddSpeechButton, noop);
		case 'addBox':
			return HtmlCommand.focus(AddBoxButton, noop);
		case 'speechHeading':
			return HtmlCommand.focus(SpeechHeading, noop);
		default:
			return null;
	}
};

/** One text change, kept, then focus where it belongs. */
const changeText = (comicId: string, panelId: string, change: PanelTextChange, focus: FocusAfter) =>
	ChangePanelText.make({ comicId, panelId, change }).pipe(
		Command.match({
			onSuccess: () => KidsPanelMessage.Kept({ focus }),
			onFailure: () => KidsPanelMessage.FailedChange(),
		}),
	);

/** The lines and boxes of words. */
export const textUpdates = {
	OpenedNewText: KidsPanelDef.update('OpenedNewText', ($, { kind }) => {
		const place = placeOf($.props.comic, $.props.panelId);
		return $.evolve({
			newText: () => ({
				kind,
				characterId: kind === 'line' && place ? firstSpeaker($.props.comic, place.panel) : null,
				text: '',
				empty: false,
			}),
		}).run(
			kind === 'line' ? HtmlCommand.focus(SpeechField, noop) : HtmlCommand.focus(BoxField, noop),
		);
	}),
	PickedSpeaker: KidsPanelDef.update('PickedSpeaker', ($, { characterId }) =>
		$.evolve({ newText: (draft) => draft && { ...draft, characterId } }),
	),
	ChangedNewText: KidsPanelDef.update('ChangedNewText', ($, { text }) =>
		$.evolve({ newText: (draft) => draft && { ...draft, text, empty: false } }),
	),
	CancelledNewText: KidsPanelDef.update('CancelledNewText', ($) => {
		const kind = $.model.newText?.kind;
		return $.evolve({ newText: () => null }).run(
			kind === 'line'
				? HtmlCommand.focus(AddSpeechButton, noop)
				: HtmlCommand.focus(AddBoxButton, noop),
		);
	}),
	SubmittedNewText: KidsPanelDef.update('SubmittedNewText', ($) => {
		const draft = $.model.newText;
		if (draft === null) {
			return $.model;
		}
		const change = Schema.decodeUnknownOption(PanelTextChangeSchema)(
			draft.kind === 'line'
				? { _tag: 'AddLine', characterId: draft.characterId, text: draft.text }
				: { _tag: 'AddCaption', text: draft.text },
		);
		if (change._tag === 'None' || (draft.kind === 'line' && draft.characterId === null)) {
			return $.evolve({ newText: () => ({ ...draft, empty: true }) }).run(
				draft.kind === 'line'
					? HtmlCommand.focus(SpeechField, noop)
					: HtmlCommand.focus(BoxField, noop),
			);
		}
		return $.evolve({ newText: () => null }).run(
			changeText(
				$.props.comic.id,
				$.props.panelId,
				change.value,
				draft.kind === 'line' ? 'addSpeech' : 'addBox',
			),
		);
	}),
	// The draft is the Model's, so a redraw while typing doesn't reset the field (#1078).
	ChangedEditText: KidsPanelDef.update('ChangedEditText', ($, { kind, index, text }) =>
		$.evolve({ editing: () => ({ kind, index, text }) }),
	),
	// Kept when the field is left. The draft stays until the change is kept, so the field
	// doesn't flash back to the old words in between.
	EditedText: KidsPanelDef.update('EditedText', ($, { kind, index, text }) => {
		const change = Schema.decodeUnknownOption(PanelTextChangeSchema)({
			_tag: 'Edit',
			kind,
			index,
			text,
		});
		if (change._tag === 'None') {
			// An emptied text keeps its words: removing is its own button.
			return $.evolve({ editing: () => null });
		}
		return $.run(
			ChangePanelText.make({
				comicId: $.props.comic.id,
				panelId: $.props.panelId,
				change: change.value,
			}).pipe(
				Command.match({
					onSuccess: () => KidsPanelMessage.EditKept(),
					onFailure: () => KidsPanelMessage.FailedChange(),
				}),
			),
		);
	}),
	EditKept: KidsPanelDef.update('EditKept', ($) =>
		$.evolve({ editing: () => null, failed: false }),
	),
	// The removed text's button goes, so focus goes to the step's heading (forms.md).
	RemovedText: KidsPanelDef.update('RemovedText', ($, { kind, index }) =>
		$.evolve({ editing: () => null }).run(
			changeText(
				$.props.comic.id,
				$.props.panelId,
				{ _tag: 'Remove', kind, index },
				'speechHeading',
			),
		),
	),
};
