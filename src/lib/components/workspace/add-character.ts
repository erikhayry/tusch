import { Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';
import { AddCharacter } from '#lib/features/comics/client/add-character.ts';
import { CharacterInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { CHARACTER_LOOK_MAX_LENGTH } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './workspace.module.css';
import dialogStyles from './dialog.module.css';
import textStyles from './text.module.css';
import kit from '../kit/controls.module.css';
import surface from '../kit/surfaces.module.css';

const TRIGGER_ID = 'add-character';

const FieldErrorsSchema = Schema.Struct({
	name: Schema.Boolean,
	look: Schema.NullOr(Schema.Literals(['missing', 'tooLong'])),
});
type FieldErrors = typeof FieldErrorsSchema.Type;
const NO_ERRORS: FieldErrors = { name: false, look: null };

const AddCharacterModel = Schema.Struct({
	open: Schema.Boolean,
	name: Schema.String,
	look: Schema.String,
	errors: FieldErrorsSchema,
	/** A character is being kept: another press waits (REQ-032). */
	saving: Schema.Boolean,
	failed: Schema.Boolean,
});
type AddCharacterModel = typeof AddCharacterModel.Type;

export const AddCharacterMessage = UiSchema.TaggedEnum({
	Opened: {},
	Closed: {},
	ChangedName: { text: Schema.String },
	ChangedLook: { text: Schema.String },
	Submitted: {},
	Added: {},
	Failed: {},
});

/** What is wrong with a typed look, if anything. */
const lookErrorOf = (look: string) => {
	if (look.trim() === '') {
		return 'missing';
	}
	return look.trim().length > CHARACTER_LOOK_MAX_LENGTH ? 'tooLong' : null;
};

/** What the look's field says is wrong with it. */
export const lookErrorText = (error: ReturnType<typeof lookErrorOf>) => {
	if (error === null) {
		return null;
	}
	return error === 'missing' ? m.lookMissing() : m.lookTooLong({ max: CHARACTER_LOOK_MAX_LENGTH });
};

/** The fields a typed character marks, or none when it is valid (REQ-494-5). */
export const characterErrors = (name: string, look: string): FieldErrors => ({
	name: name.trim() === '',
	look: lookErrorOf(look),
});

/**
 * Add character, on a written comic's Cast tab (docs/v2/ux-proposal.md, "Cast"): a dialog that
 * takes a name and a look of up to 500 characters, kept as typed (REQ-494-4 … REQ-494-6). Cancel
 * and Escape add nothing, and focus goes back to the button.
 */
export const AddCharacterFormNoDeps = Html.component({
	name: 'AddCharacterForm',
	props: Schema.Struct({ comicId: Schema.String }),
	model: AddCharacterModel,
	message: AddCharacterMessage,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: (): AddCharacterModel => ({
		open: false,
		name: '',
		look: '',
		errors: NO_ERRORS,
		saving: false,
		failed: false,
	}),
	update: {
		// Each opening starts empty: a cancelled character is not kept.
		Opened: ($) => $.evolve({ open: true, name: '', look: '', errors: NO_ERRORS, failed: false }),
		Closed: ($) => ($.model.saving ? $.model : $.evolve({ open: false })),
		ChangedName: ($, { text }) =>
			$.evolve({ name: text, errors: (errors) => ({ ...errors, name: false }) }),
		ChangedLook: ($, { text }) =>
			$.evolve({ look: text, errors: (errors) => ({ ...errors, look: null }) }),
		Submitted: ($) => {
			if ($.model.saving) {
				return $.model;
			}
			const character = Schema.decodeUnknownOption(CharacterInputSchema)({
				name: $.model.name,
				look: $.model.look,
			});
			if (character._tag === 'None') {
				return $.evolve({ errors: characterErrors($.model.name, $.model.look) });
			}
			return $.evolve({ saving: true, failed: false }).run(
				AddCharacter.make({ comicId: $.props.comicId, character: character.value }).pipe(
					Command.match({
						onSuccess: () => AddCharacterMessage.Added(),
						onFailure: () => AddCharacterMessage.Failed(),
					}),
					// The Cast tab has the character before the dialog goes.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		Added: ($) => $.evolve({ saving: false, open: false }),
		Failed: ($) => $.evolve({ saving: false, failed: true }),
	},
	view: (h, model) => {
		const lookLength = model.look.trim().length;
		const lookError = lookErrorText(model.errors.look);
		return Dialog(h, {
			props: { open: model.open, triggerId: model.open ? TRIGGER_ID : null },
			onEmit: {
				RequestedOpen: () => AddCharacterMessage.Opened(),
				RequestedClose: () => AddCharacterMessage.Closed(),
				Settled: () => undefined,
			},
			view: (dialog) =>
				h.div.class(styles.addCharacter).children(
					dialog
						.trigger(h.button.class(kit.button).attrs({ id: TRIGGER_ID, type: 'button' }))
						.children(m.addCharacter()),
					dialog.portal(h.div)?.children(
						dialog.backdrop(h.div.class(surface.backdrop)),
						dialog.viewport(h.div.class(dialogStyles.dialogViewport)).children(
							dialog.popup(h.div.class(surface.dialog)).children(
								dialog.title(h.h2.class(textStyles.heading)).children(m.addCharacter()),
								h.form
									.class(dialogStyles.dialogForm)
									.attr('novalidate', '')
									.on('submit', AddCharacterMessage.Submitted())
									.children(
										h.label
											.class(textStyles.label)
											.attr('for', 'add-character-name')
											.children(m.characterName()),
										dialog.initialFocus(
											h.input
												.class(kit.field)
												.attrs({
													id: 'add-character-name',
													type: 'text',
													...(model.errors.name
														? {
																'aria-invalid': 'true',
																'aria-describedby': 'add-character-name-error',
															}
														: {}),
												})
												.value(model.name)
												.on('input', ({ value }) =>
													AddCharacterMessage.ChangedName({ text: value }),
												),
										),
										model.errors.name
											? h.p
													.class(textStyles.error)
													.attr('id', 'add-character-name-error')
													.children(m.nameMissing())
											: null,
										h.label
											.class(textStyles.label)
											.attr('for', 'add-character-look')
											.children(m.characterLook()),
										h.textarea
											.class(kit.textarea)
											.attrs({
												id: 'add-character-look',
												rows: '4',
												'aria-describedby': [
													'add-character-look-hint',
													lookError === null ? null : 'add-character-look-error',
												]
													.filter((id) => id !== null)
													.join(' '),
												...(lookError === null ? {} : { 'aria-invalid': 'true' }),
											})
											.value(model.look)
											.on('input', ({ value }) => AddCharacterMessage.ChangedLook({ text: value })),
										h.p
											.class(
												lookLength > CHARACTER_LOOK_MAX_LENGTH ? textStyles.error : textStyles.hint,
											)
											.attr('id', 'add-character-look-hint')
											.children(m.lookCount({ count: lookLength, max: CHARACTER_LOOK_MAX_LENGTH })),
										lookError === null
											? null
											: h.p
													.class(textStyles.error)
													.attr('id', 'add-character-look-error')
													.children(lookError),
										model.failed
											? h.p
													.class(textStyles.error)
													.attr('role', 'alert')
													.children(m.characterNotAdded())
											: null,
										h.div
											.class(dialogStyles.dialogActions)
											.children(
												h.button
													.class(kit.button)
													.attr('type', 'submit')
													.children(m.addCharacter()),
												dialog
													.close(h.button.class(kit.button).attr('type', 'button'))
													.children(m.cancel()),
											),
									),
							),
						),
					),
				),
		});
	},
});

export const AddCharacterForm = AddCharacterFormNoDeps.pipe(Component.provide(AddCharacter.layer));
