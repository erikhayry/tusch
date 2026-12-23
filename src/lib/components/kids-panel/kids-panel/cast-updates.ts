// Who is in the panel, and a new character written here.
import { Schema } from 'effect';
import { Command } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { CharacterInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { AddKidsCharacter, SetPanelCast } from '#lib/features/panels/client/kids-panel.ts';
import { KidsPanelDef, KidsPanelMessage, noop, placeOf } from './model';

export const NewCharacterButton = Html.ref('KidsPanel.newCharacter', 'button');
export const CharacterNameField = Html.ref('KidsPanel.characterName', 'input');
export const CharacterLookField = Html.ref('KidsPanel.characterLook', 'textarea');
export const CastToggle = Html.ref('KidsPanel.cast', 'button');

/** Who is in the panel, and a new character written here. */
export const castUpdates = {
	ToggledCast: KidsPanelDef.update('ToggledCast', ($, { characterId, pressed }) => {
		const place = placeOf($.props.comic, $.props.panelId);
		if (place === null) {
			return $.model;
		}
		const others = (place.panel.characterIds ?? []).filter((id) => id !== characterId);
		return $.run(
			SetPanelCast.make({
				comicId: $.props.comic.id,
				panelId: $.props.panelId,
				characterIds: pressed ? [...others, characterId] : others,
			}).pipe(
				Command.match({
					onSuccess: () => KidsPanelMessage.Kept({ focus: 'none' }),
					onFailure: () => KidsPanelMessage.FailedChange(),
				}),
			),
		);
	}),
	OpenedNewCharacter: KidsPanelDef.update('OpenedNewCharacter', ($) =>
		$.evolve({ newCharacter: () => ({ name: '', look: '', checked: false }) }).run(
			HtmlCommand.focus(CharacterNameField, noop),
		),
	),
	ChangedCharacterName: KidsPanelDef.update('ChangedCharacterName', ($, { text }) =>
		$.evolve({ newCharacter: (draft) => draft && { ...draft, name: text } }),
	),
	ChangedCharacterLook: KidsPanelDef.update('ChangedCharacterLook', ($, { text }) =>
		$.evolve({ newCharacter: (draft) => draft && { ...draft, look: text } }),
	),
	CancelledCharacter: KidsPanelDef.update('CancelledCharacter', ($) =>
		$.evolve({ newCharacter: () => null }).run(HtmlCommand.focus(NewCharacterButton, noop)),
	),
	SubmittedCharacter: KidsPanelDef.update('SubmittedCharacter', ($) => {
		const draft = $.model.newCharacter;
		if (draft === null) {
			return $.model;
		}
		const input = Schema.decodeUnknownOption(CharacterInputSchema)({
			name: draft.name,
			look: draft.look,
		});
		if (input._tag === 'None') {
			return $.evolve({ newCharacter: () => ({ ...draft, checked: true }) }).run(
				draft.name.trim() === ''
					? HtmlCommand.focus(CharacterNameField, noop)
					: HtmlCommand.focus(CharacterLookField, noop),
			);
		}
		return $.run(
			AddKidsCharacter.make({
				comicId: $.props.comic.id,
				panelId: $.props.panelId,
				input: input.value,
			}).pipe(
				Command.match({
					onSuccess: () => KidsPanelMessage.AddedCharacter(),
					onFailure: () => KidsPanelMessage.FailedChange(),
				}),
				// The new character's toggle is drawn before it takes focus.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// Focus goes to the new character's toggle, in the panel already.
	AddedCharacter: KidsPanelDef.update('AddedCharacter', ($) => {
		const added = $.props.comic.characters.at(-1);
		return $.evolve({ newCharacter: () => null, failed: false }).run(
			added
				? HtmlCommand.focus(CastToggle.at(added.id), noop)
				: HtmlCommand.focus(NewCharacterButton, noop),
		);
	}),
};
