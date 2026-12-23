// A panel's captions and speech, and editing them in place (#800).
import type { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import type { PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';
import { CanvasBoxField, canvasBoxRef } from '../canvas-refs';
import styles from './panel.module.css';
import boxStyles from '../box-edit.module.css';
import kit from '../../kit/controls.module.css';
import type { Canvas, CanvasBoxEdit } from './canvas-options';

const styled = <B extends { readonly attr: (name: 'style', value: string) => B }>(
	box: B,
	style: string | null,
) => (style === null ? box : box.attr('style', style));

/**
 * The room between a panel's captions and its lines. With no image it holds the start of the
 * scene, over the sketch (#830): decoration too, as the right panel has the whole scene.
 */
const between = <M>(h: Html.H<M>, panel: Panel) => {
	const scene = panel.visualDescription.trim();
	return panel.image !== undefined || scene === ''
		? h.span.class(styles.spacer)
		: h.span
				.class(styles.spacer, styles.sceneRoom)
				.attr('aria-hidden', 'true')
				.children(h.span.class(styles.scene).attr('data-scene', '').children(scene));
};

/** Captions over the top, speech over the bottom, as the Reader draws them. */
export const boxes = <M>(h: Html.H<M>, at: Canvas<M>, panel: Panel) => {
	const { looks } = at;
	return h.div
		.class(styles.boxes)
		.attr('aria-hidden', 'true')
		.children(
			...panel.captions.map((caption, index) =>
				styled(
					h.span.key(`caption-${index}`).class(...looks.caption.classes),
					looks.caption.style,
				).children(caption),
			),
			between(h, panel),
			...panel.dialogue.map(({ text }, index) =>
				styled(
					h.span.key(`line-${index}`).class(...looks.speech.classes),
					looks.speech.style,
				).children(text),
			),
		);
};

/** The field a box turns into while its text is edited, with Save and Cancel. */
const boxField = <M>(h: Html.H<M>, at: Canvas<M>, edit: CanvasBoxEdit) => {
	const { edits } = at;

	const label = edit.kind === 'caption' ? m.editCaption : m.editLine;
	return h.form
		.key(`edit-${edit.kind}-${edit.index}`)
		.class(boxStyles.boxForm)
		.attr('novalidate', '')
		.on('submit', edits.onSubmitBox())
		.children(
			h.input
				.class(boxStyles.boxInput)
				.ref(CanvasBoxField)
				.attrs({
					type: 'text',
					'aria-label': label({ number: edit.index + 1 }),
					...(edit.empty ? { 'aria-invalid': 'true', 'aria-describedby': 'canvas-box-error' } : {}),
				})
				.value(edit.text)
				.on('input', ({ value }) => edits.onChangeBox(value))
				.on('keydown', ({ key }) => (key === 'Escape' ? edits.onCancelBox() : undefined)),
			edit.empty
				? h.p.class(boxStyles.boxError).attr('id', 'canvas-box-error').children(m.textEmpty())
				: null,
			h.span
				.class(boxStyles.boxActions)
				.children(
					h.button.class(kit.button).attr('type', 'submit').children(m.save()),
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.on('click', edits.onCancelBox())
						.children(m.cancel()),
				),
		);
};

/** The selected panel's boxes, over its picture: each a button that edits its text in place,
 * as page edit mode's were (#800). They sit beside the panel's link, as a link holds no button. */
export const editableBoxes = <M>(h: Html.H<M>, at: Canvas<M>, panel: Panel) => {
	const { edits, looks } = at;

	const box = (kind: PanelTextKind, index: number, text: string) => {
		const edit = edits.boxEdit;
		if (edit?.panelId === panel.id && edit.kind === kind && edit.index === index) {
			return boxField(h, at, edit);
		}
		const look = kind === 'caption' ? looks.caption : looks.speech;
		const label = kind === 'caption' ? m.editCaptionText : m.editLineText;
		return styled(h.button.class(...look.classes, boxStyles.box), look.style)
			.key(`${kind}-${index}`)
			.ref(canvasBoxRef(panel.id, kind, index))
			.attrs({ type: 'button', 'aria-label': label({ number: index + 1, text }) })
			.on('click', edits.onStartBox(panel.id, kind, index))
			.children(text);
	};
	return h.div
		.class(styles.boxes, styles.editableBoxes)
		.children(
			...panel.captions.map((caption, index) => box('caption', index, caption)),
			between(h, panel),
			...panel.dialogue.map(({ text }, index) => box('line', index, text)),
		);
};
