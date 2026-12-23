// The panel's captions and lines, and the fields for new ones.
import { Select } from 'effect/ui/kit';
import type { PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import panelTextStyles from '../panel-text.module.css';
import textStyles from '../text.module.css';
import kit from '../../kit/controls.module.css';
import { PanelTextDef, PanelTextMessage, type PanelTextModel } from './model';
import { HEADINGS, NewLineField } from './focus';
import { headOf, row } from './text-row';
import { suggestionsFor } from './suggestions';

/** A list's heading, which gets focus when its last text goes. */
const heading = PanelTextDef.fragment((h, kind: PanelTextKind) =>
	h.h2
		.class(textStyles.heading)
		.ref(HEADINGS[kind])
		.attrs({ id: `panel-text-${kind}-heading`, tabindex: '-1' })
		.children(kind === 'caption' ? m.captions() : m.dialogue()),
);

/** A written comic's new line: who says it, from its characters, and what (REQ-524-4). */
export const newLineForm = PanelTextDef.fragment((h, model: PanelTextModel) => {
	const { comic } = h.props;
	const { newLine } = model;
	const speakers = comic.characters.map(({ id, name }) => ({ value: id, label: name }));
	const lineErrors = [
		newLine.noSpeaker ? 'panel-text-speaker-error' : null,
		newLine.empty ? 'panel-text-new-line-error' : null,
	].filter((id) => id !== null);
	const addLine = !comic.written
		? null
		: speakers.length === 0
			? h.p.class(textStyles.hint).children(m.addCharacterFirst())
			: h.form
					.class(panelTextStyles.textEdit)
					.attr('novalidate', '')
					.on('submit', PanelTextMessage.SubmittedNewLine())
					.children(
						Select(h, {
							key: 'speaker',
							props: {
								open: model.speakersOpen,
								items: speakers,
								placeholder: m.chooseSpeaker(),
								...(newLine.characterId !== null && { value: newLine.characterId }),
							},
							onEmit: {
								RequestedOpen: () => PanelTextMessage.OpenedSpeakers(),
								RequestedClose: () => PanelTextMessage.ClosedSpeakers(),
								Picked: ({ value }) =>
									PanelTextMessage.PickedSpeaker({ characterId: String(value) }),
								Settled: () => undefined,
							},
							view: (select) =>
								h.div.class(panelTextStyles.field).children(
									select.label(h.div.class(textStyles.label)).children(m.speaker()),
									select
										.trigger(
											h.button.class(kit.field).attrs({
												type: 'button',
												...(newLine.noSpeaker
													? {
															'aria-invalid': 'true',
															'aria-describedby': 'panel-text-speaker-error',
														}
													: {}),
											}),
										)
										.children(select.value(h.span)),
									newLine.noSpeaker
										? h.p
												.class(textStyles.error)
												.attr('id', 'panel-text-speaker-error')
												.children(m.speakerMissing())
										: null,
									select.positioner(h.div).children(
										select.popup(h.div.class(panelTextStyles.options)).children(
											model.speakersOpen &&
												speakers.map((item) =>
													select
														.item({
															element: h.div.class(panelTextStyles.option),
															value: item.value,
														})
														.children(select.itemText(h.div).children(item.label)),
												),
										),
									),
								),
						}),
						h.label
							.class(textStyles.label)
							.attr('for', 'panel-text-new-line')
							.children(m.newLine()),
						h.input
							.class(kit.field)
							.ref(NewLineField)
							.attrs({
								id: 'panel-text-new-line',
								type: 'text',
								...(newLine.empty
									? { 'aria-invalid': 'true', 'aria-describedby': 'panel-text-new-line-error' }
									: {}),
							})
							.value(newLine.text)
							.on('input', ({ value }) => PanelTextMessage.ChangedNewLine({ text: value })),
						newLine.empty
							? h.p
									.class(textStyles.error)
									.attr('id', 'panel-text-new-line-error')
									.children(m.textEmpty())
							: null,
						h.button
							.class(kit.button)
							.attrs({
								type: 'submit',
								...(lineErrors.length > 0 && { 'aria-describedby': lineErrors.join(' ') }),
							})
							.children(m.addLine()),
					);

	return addLine;
});

/** The panel's captions, and the field for a new one. */
export const captionsOf = PanelTextDef.fragment((h, model: PanelTextModel, panel: Panel) => {
	const newCaptionError = 'panel-text-new-caption-error';
	return [
		heading(h, 'caption'),
		panel.captions.length === 0
			? h.p.class(textStyles.hint).children(m.noCaptions())
			: h.ul
					.class(panelTextStyles.lines)
					.attr('aria-labelledby', 'panel-text-caption-heading')
					.children(
						panel.captions.map((caption, index) =>
							h.li
								.key(`caption-${index}`)
								.children(
									row(h, model, 'caption', index, panel.captions.length, h.span.children(caption)),
									suggestionsFor(h, model, 'caption', index),
								),
						),
					),
		h.form
			.class(panelTextStyles.textEdit)
			.attr('novalidate', '')
			.on('submit', PanelTextMessage.SubmittedNewCaption())
			.children(
				h.label
					.class(textStyles.label)
					.attr('for', 'panel-text-new-caption')
					.children(m.newCaption()),
				h.input
					.class(kit.field)
					.attrs({
						id: 'panel-text-new-caption',
						type: 'text',
						...(model.newCaptionEmpty
							? { 'aria-invalid': 'true', 'aria-describedby': newCaptionError }
							: {}),
					})
					.value(model.newCaption)
					.on('input', ({ value }) => PanelTextMessage.ChangedNewCaption({ text: value })),
				model.newCaptionEmpty
					? h.p.class(textStyles.error).attr('id', newCaptionError).children(m.captionEmpty())
					: null,
				h.button.class(kit.button).attr('type', 'submit').children(m.addCaption()),
			),
	];
});

/** The panel's lines, each with its speaker. */
export const linesOf = PanelTextDef.fragment((h, model: PanelTextModel, panel: Panel) => {
	const names = new Map(h.props.comic.characters.map(({ id, name }) => [id, name]));
	return [
		heading(h, 'line'),
		panel.dialogue.length === 0
			? h.p.class(textStyles.hint).children(m.noDialogue())
			: h.ul
					.class(panelTextStyles.lines)
					.attr('aria-labelledby', 'panel-text-line-heading')
					.children(
						panel.dialogue.map((line, index) =>
							h.li
								.key(`line-${index}`)
								.class(panelTextStyles.line)
								.children(
									headOf(h, panel, line.characterId),
									h.div
										.class(panelTextStyles.textRow)
										.children(
											row(
												h,
												model,
												'line',
												index,
												panel.dialogue.length,
												h.span.children(
													h.span
														.class(panelTextStyles.speaker)
														.children(names.get(line.characterId) ?? ''),
													' ',
													line.text,
												),
											),
											suggestionsFor(h, model, 'line', index),
										),
								),
						),
					),
	];
});
