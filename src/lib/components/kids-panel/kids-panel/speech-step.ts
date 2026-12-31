// Step 3: what they say.
import { RadioGroup } from 'effect/ui/kit';
import type { PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import styles from '../kids-panel.module.css';
import kit from '../../kit/controls.module.css';
import { KidsPanelDef, KidsPanelMessage, type KidsPanelModel, castOf } from './model';
import {
	AddBoxButton,
	AddSpeechButton,
	BoxField,
	SpeechField,
	SpeechHeading,
} from './text-updates';

/**
 * A kept line or box of words: its words to change, and Remove. While it is typed in, the field
 * shows the Model's draft, so a redraw doesn't reset what the child has typed (#1078).
 */
const textRow = KidsPanelDef.fragment(
	(
		h,
		model: KidsPanelModel,
		kind: PanelTextKind,
		index: number,
		label: string,
		text: string,
		remove: string,
	) => {
		const id = `kids-${kind}-${index}`;
		const editing = model.editing;
		const shown = editing?.kind === kind && editing.index === index ? editing.text : text;
		return h.div
			.key(`${kind}-${index}`)
			.class(styles.textRow)
			.children(
				h.label.class(styles.rowLabel).attr('for', id).children(label),
				h.input
					.class(kit.field)
					.attrs({ id, type: 'text' })
					.value(shown)
					.on('input', ({ value }) =>
						KidsPanelMessage.ChangedEditText({ kind, index, text: value }),
					)
					.on('change', ({ value }) => KidsPanelMessage.EditedText({ kind, index, text: value })),
				h.button
					.class(kit.button, styles.remove)
					.attr('type', 'button')
					.on('click', KidsPanelMessage.RemovedText({ kind, index }))
					.children(remove),
			);
	},
);

/** A new line, with who says it, or a new box of words. */
const newTextForm = KidsPanelDef.fragment((h, model: KidsPanelModel, panel: Panel) => {
	const { comic } = h.props;
	const newText = model.newText;
	const speakers = castOf(comic, panel).length > 0 ? castOf(comic, panel) : comic.characters;
	if (newText === null) {
		return null;
	}
	const missing = newText.kind === 'line' ? m.kidsSpeechMissing() : m.kidsBoxMissing();
	return h.div.class(styles.newForm).children(
		newText.kind === 'line'
			? RadioGroup(h, {
					key: 'kids-speaker',
					props: {
						value: newText.characterId ?? '',
						items: speakers.map(({ id }) => ({ value: id })),
					},
					onEmit: {
						Picked: ({ value }) => KidsPanelMessage.PickedSpeaker({ characterId: value }),
					},
					view: (group) =>
						h.div.class(styles.field).children(
							h.span.class(styles.label).attr('id', 'kids-speaker-label').children(m.kidsWhoSays()),
							group
								.root(h.div.class(styles.chips).attr('aria-labelledby', 'kids-speaker-label'))
								.children(
									speakers.map((character) =>
										group
											.radio({
												element: h.button.class(kit.button, styles.chip).key(character.id),
												value: character.id,
											})
											.children(character.name),
									),
								),
						),
				})
			: null,
		h.div.class(styles.field).children(
			h.label
				.class(styles.label)
				.attr('for', 'kids-new-text')
				.children(newText.kind === 'line' ? m.kidsWhatSay() : m.kidsBoxText()),
			h.input
				.class(kit.field)
				.ref(newText.kind === 'line' ? SpeechField : BoxField)
				.attrs({
					id: 'kids-new-text',
					type: 'text',
					...(newText.empty && {
						'aria-invalid': 'true',
						'aria-describedby': 'kids-new-text-error',
					}),
				})
				.value(newText.text)
				.on('input', ({ value }) => KidsPanelMessage.ChangedNewText({ text: value })),
			newText.empty
				? h.p.class(styles.error).attr('id', 'kids-new-text-error').children(missing)
				: null,
		),
		h.div
			.class(styles.actions)
			.children(
				h.button
					.class(kit.primary)
					.attr('type', 'button')
					.on('click', KidsPanelMessage.SubmittedNewText())
					.children(m.kidsAdd()),
				h.button
					.class(kit.button)
					.attr('type', 'button')
					.on('click', KidsPanelMessage.CancelledNewText())
					.children(m.cancel()),
			),
	);
});

/** Add speech, with someone to say it, and Add a box of words. */
const addButtons = KidsPanelDef.fragment((h, speech: boolean) =>
	h.div.class(styles.actions).children(
		speech
			? h.button
					.class(kit.button)
					.ref(AddSpeechButton)
					.attr('type', 'button')
					.on('click', KidsPanelMessage.OpenedNewText({ kind: 'line' }))
					.children(m.kidsAddSpeech())
			: null,
		h.button
			.class(kit.button)
			.ref(AddBoxButton)
			.attr('type', 'button')
			.on('click', KidsPanelMessage.OpenedNewText({ kind: 'caption' }))
			.children(m.kidsAddBox()),
	),
);

/** 3. What they say: speech and boxes of words, typed by the child. */
export const speechStep = KidsPanelDef.fragment((h, model: KidsPanelModel, panel: Panel) => {
	const { comic } = h.props;
	const newText = model.newText;
	const nameOf = (characterId: string) =>
		comic.characters.find(({ id }) => id === characterId)?.name ?? '';

	return h.section
		.class(styles.step)
		.attr('aria-labelledby', 'kids-speech-title')
		.children(
			h.h2
				.class(styles.stepTitle)
				.ref(SpeechHeading)
				.attrs({ id: 'kids-speech-title', tabindex: '-1' })
				.children(m.kidsStepSpeech()),
			panel.dialogue.map((line, lineIndex) =>
				textRow(
					h,
					model,
					'line',
					lineIndex,
					m.kidsSpeechOf({ name: nameOf(line.characterId) }),
					line.text,
					m.kidsRemoveSpeech({ name: nameOf(line.characterId) }),
				),
			),
			panel.captions.map((caption, captionIndex) =>
				textRow(
					h,
					model,
					'caption',
					captionIndex,
					m.kidsBoxNumber({ number: captionIndex + 1 }),
					caption,
					m.kidsRemoveBox({ number: captionIndex + 1 }),
				),
			),
			newTextForm(h, model, panel),
			newText === null ? addButtons(h, comic.characters.length > 0) : null,
		);
});
