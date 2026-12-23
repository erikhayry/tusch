// The characters of a kids comic: a row for each, and Add character.
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { CHARACTER_LOOK_MAX_LENGTH } from '#lib/types/comic.ts';
import styles from '../kids-composer.module.css';
import kit from '../../kit/controls.module.css';
import {
	type CharacterRow,
	KidsComposerDef,
	KidsComposerMessage,
	type KidsComposerModel,
	type LookError,
	kidsErrors,
} from './model';

export const NameField = Html.ref('KidsComposer.name', 'input');
export const LookField = Html.ref('KidsComposer.look', 'textarea');
export const AddButton = Html.ref('KidsComposer.add', 'button');

const LOOK_ERRORS: Record<LookError, () => string> = {
	missing: () => m.kidsLookMissing(),
	tooLong: () => m.kidsLookTooLong({ max: CHARACTER_LOOK_MAX_LENGTH }),
};

/** A character: a name, a look, and Remove while there is another. */
const characterRow = KidsComposerDef.fragment(
	(h, model: KidsComposerModel, row: CharacterRow, index: number) => {
		const rowErrors = kidsErrors(model).characters[index];
		const nameInvalid = model.checked && rowErrors?.name === true;
		const lookError = model.checked ? (rowErrors?.look ?? null) : null;
		const id = (part: string) => `kids-${row.key}-${part}`;
		const number = index + 1;
		return h.fieldset
			.key(row.key)
			.class(styles.character)
			.children(
				h.legend.class(styles.legend).children(m.kidsCharacterNumber({ number })),
				h.div.class(styles.field).children(
					h.label.class(styles.label).attr('for', id('name')).children(m.characterName()),
					h.input
						.class(kit.field)
						.ref(NameField.at(row.key))
						.attrs({
							id: id('name'),
							type: 'text',
							...(nameInvalid
								? { 'aria-invalid': 'true', 'aria-describedby': id('name-error') }
								: {}),
						})
						.value(row.name)
						.on('input', ({ value }) =>
							KidsComposerMessage.ChangedName({ key: row.key, text: value }),
						),
					nameInvalid
						? h.p.class(styles.error).attr('id', id('name-error')).children(m.kidsNameMissing())
						: null,
				),
				h.div.class(styles.field).children(
					h.label.class(styles.label).attr('for', id('look')).children(m.kidsCharacterLook()),
					h.textarea
						.class(kit.textarea)
						.ref(LookField.at(row.key))
						.attrs({
							id: id('look'),
							rows: '3',
							...(lookError === null
								? {}
								: { 'aria-invalid': 'true', 'aria-describedby': id('look-error') }),
						})
						.value(row.look)
						.on('input', ({ value }) =>
							KidsComposerMessage.ChangedLook({ key: row.key, text: value }),
						),
					lookError === null
						? null
						: h.p
								.class(styles.error)
								.attr('id', id('look-error'))
								.children(LOOK_ERRORS[lookError]()),
				),
				// A comic needs at least one character, so the only one can't be removed.
				model.characters.length > 1
					? h.button
							.class(kit.button)
							.attr('type', 'button')
							.on('click', KidsComposerMessage.RemovedCharacter({ key: row.key }))
							.children(m.kidsRemoveCharacter({ number }))
					: null,
			);
	},
);

/** The characters, and Add character. */
export const charactersField = KidsComposerDef.fragment((h, model: KidsComposerModel) => {
	return h.section
		.class(styles.field)
		.attr('aria-labelledby', 'kids-characters-title')
		.children(
			h.h3.class(styles.question).attr('id', 'kids-characters-title').children(m.kidsCharacters()),
			model.characters.map((row, index) => characterRow(h, model, row, index)),
			h.button
				.class(kit.button)
				.ref(AddButton)
				.attr('type', 'button')
				.on('click', KidsComposerMessage.AddedCharacter())
				.children(m.kidsAddCharacter()),
		);
});
