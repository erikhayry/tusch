// Step 2: who is in the panel.
import { Toggle } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import styles from '../kids-panel.module.css';
import kit from '../../kit/controls.module.css';
import { icon } from '../../icon/icon';
import { Plus } from 'lucide';
import { KidsPanelDef, KidsPanelMessage, type KidsPanelModel } from './model';
import {
	CastToggle,
	CharacterLookField,
	CharacterNameField,
	NewCharacterButton,
} from './cast-updates';

/** A new character: a name and a look, written here. */
const characterForm = KidsPanelDef.fragment((h, model: KidsPanelModel) => {
	const draft = model.newCharacter;
	const nameMissing = draft !== null && draft.checked && draft.name.trim() === '';
	const lookMissing = draft !== null && draft.checked && draft.look.trim() === '';
	return draft === null
		? null
		: h.div.class(styles.newForm).children(
				h.div.class(styles.field).children(
					h.label.class(styles.label).attr('for', 'kids-new-name').children(m.characterName()),
					h.input
						.class(kit.field)
						.ref(CharacterNameField)
						.attrs({
							id: 'kids-new-name',
							type: 'text',
							...(nameMissing && {
								'aria-invalid': 'true',
								'aria-describedby': 'kids-new-name-error',
							}),
						})
						.value(draft.name)
						.on('input', ({ value }) => KidsPanelMessage.ChangedCharacterName({ text: value })),
					nameMissing
						? h.p
								.class(styles.error)
								.attr('id', 'kids-new-name-error')
								.children(m.kidsNameMissing())
						: null,
				),
				h.div.class(styles.field).children(
					h.label.class(styles.label).attr('for', 'kids-new-look').children(m.kidsCharacterLook()),
					h.textarea
						.class(kit.textarea)
						.ref(CharacterLookField)
						.attrs({
							id: 'kids-new-look',
							rows: '2',
							...(lookMissing && {
								'aria-invalid': 'true',
								'aria-describedby': 'kids-new-look-error',
							}),
						})
						.value(draft.look)
						.on('input', ({ value }) => KidsPanelMessage.ChangedCharacterLook({ text: value })),
					lookMissing
						? h.p
								.class(styles.error)
								.attr('id', 'kids-new-look-error')
								.children(m.kidsLookMissing())
						: null,
				),
				h.div
					.class(styles.actions)
					.children(
						h.button
							.class(kit.primary)
							.attr('type', 'button')
							.on('click', KidsPanelMessage.SubmittedCharacter())
							.children(m.kidsAddCharacterHere()),
						h.button
							.class(kit.button)
							.attr('type', 'button')
							.on('click', KidsPanelMessage.CancelledCharacter())
							.children(m.cancel()),
					),
			);
});

/** 2. Who is in it: a toggle per character, and a new one written here. */
export const castStep = KidsPanelDef.fragment((h, model: KidsPanelModel, panel: Panel) => {
	const { comic } = h.props;
	const draft = model.newCharacter;
	return h.section
		.class(styles.step)
		.attr('aria-labelledby', 'kids-cast-title')
		.children(
			h.h2.class(styles.stepTitle).attr('id', 'kids-cast-title').children(m.kidsStepCast()),
			h.div
				.class(styles.chips)
				.attrs({ role: 'group', 'aria-labelledby': 'kids-cast-title' })
				.children(
					comic.characters.map((character) =>
						Toggle(h, {
							element: h.button.key(character.id).ref(CastToggle.at(character.id)),
							props: { pressed: panel.characterIds?.includes(character.id) ?? false },
							onToggle: ({ pressed }) =>
								KidsPanelMessage.ToggledCast({ characterId: character.id, pressed }),
						})
							.class(kit.button, styles.chip)
							.children(character.name),
					),
					draft === null
						? h.button
								.class(kit.button, styles.chip)
								.ref(NewCharacterButton)
								.attr('type', 'button')
								.on('click', KidsPanelMessage.OpenedNewCharacter())
								.children(icon(h, Plus), m.kidsNewCharacter())
						: null,
				),
			characterForm(h, model),
		);
});
