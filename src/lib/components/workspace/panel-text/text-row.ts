// One caption or line, and the field that edits it.
import type { View } from 'effect/ui';
import type { PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import { StoredImage } from '../../stored-image/stored-image';
import panelTextStyles from '../panel-text.module.css';
import textStyles from '../text.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { type Button, PanelTextDef, PanelTextMessage, type PanelTextModel } from './model';
import { EditField, buttonRef } from './focus';

/** The words each kind of text uses, built per draw so they follow the language. */
const WORDS = {
	caption: {
		label: m.captionNumber,
		edit: m.editCaption,
		suggest: m.suggestForCaption,
		remove: m.deleteCaption,
		up: m.moveCaptionUp,
		down: m.moveCaptionDown,
	},
	line: {
		label: m.lineNumber,
		edit: m.editLine,
		suggest: m.suggestForLine,
		remove: m.deleteLine,
		up: m.moveLineUp,
		down: m.moveLineDown,
	},
} as const;

/** A speaker's head from the panel's current image, beside their lines (REQ-018). */
export const headOf = PanelTextDef.fragment((h, panel: Panel, characterId: string) => {
	const { comic } = h.props;
	// An uploaded image has no crops, so the replaced image's heads don't show (REQ-584-4); a
	// panel saved before crops were listed matches them by panel.

	const current = panel.imageCropIds;
	const crop = comic.characters
		.find(({ id }) => id === characterId)
		?.images.find((image) => (current ? current.includes(image.id) : image.panelId === panel.id));
	return crop
		? h.span.class(panelTextStyles.head).children(
				StoredImage(h, {
					key: crop.head.src,
					// The name follows, so the picture adds nothing to read aloud.
					props: {
						src: crop.head.src,
						alt: '',
						width: crop.head.width,
						height: crop.head.height,
					},
				}),
			)
		: null;
});

/** The field that edits a caption or a line, with Save and Cancel. */
const editField = PanelTextDef.fragment((h, editing: NonNullable<PanelTextModel['editing']>) => {
	const { index, kind } = editing;
	const words = WORDS[kind];
	const number = index + 1;
	const fieldId = `panel-text-${kind}-${index}`;
	const errorId = `${fieldId}-error`;
	return h.form
		.class(panelTextStyles.textEdit)
		.attr('novalidate', '')
		.on('submit', PanelTextMessage.SubmittedEdit())
		.children(
			h.label.class(textStyles.label).attr('for', fieldId).children(words.label({ number })),
			h.input
				.class(kit.field)
				.ref(EditField)
				.attrs({
					id: fieldId,
					type: 'text',
					...(editing.empty ? { 'aria-invalid': 'true', 'aria-describedby': errorId } : {}),
				})
				.value(editing.text)
				.on('input', ({ value }) => PanelTextMessage.ChangedEdit({ text: value }))
				.on('keydown', ({ key }) =>
					key === 'Escape' ? PanelTextMessage.CancelledEdit() : undefined,
				),
			editing.empty
				? h.p.class(textStyles.error).attr('id', errorId).children(m.textEmpty())
				: null,
			h.div
				.class(panelTextStyles.textActions)
				.children(
					h.button.class(kit.button).attr('type', 'submit').children(m.save()),
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.on('click', PanelTextMessage.CancelledEdit())
						.children(m.cancel()),
				),
		);
});

/** One caption or line: its text and buttons, or the field that edits it. */
export const row = PanelTextDef.fragment(
	(
		h,
		model: PanelTextModel,
		kind: PanelTextKind,
		index: number,
		count: number,
		text: View.Input<PanelTextMessage>,
	) => {
		const words = WORDS[kind];
		const number = index + 1;
		const editing =
			model.editing?.kind === kind && model.editing.index === index ? model.editing : null;
		if (editing) {
			return editField(h, editing);
		}
		const button = (
			name: Button,
			label: string,
			visible: string,
			message: PanelTextMessage,
			byAi = false,
		) =>
			h.button
				.class(kit.button)
				.ref(buttonRef(kind, name, index))
				.attrs({ type: 'button', 'aria-label': label, ...(byAi ? usesAi() : {}) })
				.on('click', message)
				.children(byAi ? aiLabel(h, visible) : visible);
		return h.div
			.class(panelTextStyles.textRow)
			.children(
				text,
				h.div
					.class(panelTextStyles.textActions)
					.children(
						button(
							'edit',
							words.edit({ number }),
							m.edit(),
							PanelTextMessage.StartedEdit({ kind, index }),
						),
						index > 0
							? button(
									'up',
									words.up({ number }),
									m.moveUp(),
									PanelTextMessage.Moved({ kind, index, by: -1 }),
								)
							: null,
						index < count - 1
							? button(
									'down',
									words.down({ number }),
									m.moveDown(),
									PanelTextMessage.Moved({ kind, index, by: 1 }),
								)
							: null,
						button(
							'delete',
							words.remove({ number }),
							m.delete(),
							PanelTextMessage.Removed({ kind, index }),
						),
						h.reads.preferences.ai
							? button(
									'suggest',
									words.suggest({ number }),
									m.suggest(),
									PanelTextMessage.PressedSuggest({ kind, index }),
									true,
								)
							: null,
					),
			);
	},
);
