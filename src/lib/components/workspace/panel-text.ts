import { Schema } from 'effect';
import { Command, Component, UiSchema, type View } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Collapsible, Select } from 'effect/ui/kit';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import {
	type PanelTextChange,
	type PanelTextKind,
	PanelTextKindSchema,
	PanelTextSchema,
} from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, ComicSchema, type Panel } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { StoredImage } from '../stored-image/stored-image';
import { settingOf } from './setting';
import styles from './workspace.module.css';
import kit from '../kit/controls.module.css';

/** The button a text's row has: each is named for its text, as "Delete caption 2". */
const ButtonSchema = Schema.Literals(['edit', 'delete', 'up', 'down']);
type Button = typeof ButtonSchema.Type;

/** Where focus goes once an edit is kept (docs/rules/forms.md, REQ-225). */
const FocusSchema = Schema.TaggedUnion({
	Button: { kind: PanelTextKindSchema, button: ButtonSchema, index: Schema.Number },
	Heading: { kind: PanelTextKindSchema },
	/** Focus stays in the new caption field, which empties. */
	NewCaption: {},
	/** Focus stays in the new line's text field, which empties (REQ-524-4). */
	NewLine: {},
	/** Back on Edit scene once the scene is kept (REQ-524-5). */
	Scene: {},
});
type Focus = typeof FocusSchema.Type;

export const PanelTextMessage = UiSchema.TaggedEnum({
	StartedEdit: { kind: PanelTextKindSchema, index: Schema.Number },
	ChangedEdit: { text: Schema.String },
	CancelledEdit: {},
	SubmittedEdit: {},
	ChangedNewCaption: { text: Schema.String },
	SubmittedNewCaption: {},
	Removed: { kind: PanelTextKindSchema, index: Schema.Number },
	Moved: { kind: PanelTextKindSchema, index: Schema.Number, by: Schema.Literals([-1, 1]) },
	Kept: { focus: FocusSchema },
	FailedChange: {},
	ToggledScene: { open: Schema.Boolean },
	OpenedSpeakers: {},
	ClosedSpeakers: {},
	PickedSpeaker: { characterId: Schema.String },
	ChangedNewLine: { text: Schema.String },
	SubmittedNewLine: {},
	StartedScene: {},
	ChangedScene: { text: Schema.String },
	CancelledScene: {},
	SubmittedScene: {},
});
type PanelTextMessage = typeof PanelTextMessage.Type;

const PanelTextModel = Schema.Struct({
	/** The caption or line being edited, with what is typed and whether it was refused. */
	editing: Schema.NullOr(
		Schema.Struct({
			kind: PanelTextKindSchema,
			index: Schema.Number,
			text: Schema.String,
			empty: Schema.Boolean,
		}),
	),
	newCaption: Schema.String,
	newCaptionEmpty: Schema.Boolean,
	/** An edit is being kept: another waits until it is. */
	saving: Schema.Boolean,
	/** The last edit wasn't kept; it says so until the next one. */
	failed: Schema.Boolean,
	sceneOpen: Schema.Boolean,
	/** A written comic's new line: who says it, what, and which part was refused (REQ-524-4). */
	newLine: Schema.Struct({
		characterId: Schema.NullOr(Schema.String),
		text: Schema.String,
		noSpeaker: Schema.Boolean,
		empty: Schema.Boolean,
	}),
	speakersOpen: Schema.Boolean,
	/** A written comic's scene being edited, and whether it was refused (REQ-524-5). */
	scene: Schema.NullOr(Schema.Struct({ text: Schema.String, empty: Schema.Boolean })),
});
type PanelTextModel = typeof PanelTextModel.Type;

/** Refs by name, so each row's buttons can take focus after an edit. */
const buttonRef = (kind: PanelTextKind, button: Button, index: number) =>
	Html.ref(`PanelText.${kind}-${button}-${index}`, 'button');
const HEADINGS = {
	caption: Html.ref('PanelText.caption-heading', 'h2'),
	line: Html.ref('PanelText.line-heading', 'h2'),
};
const EditField = Html.ref('PanelText.edit-field', 'input');
const NewLineField = Html.ref('PanelText.new-line', 'input');
const SceneField = Html.ref('PanelText.scene-field', 'textarea');
const EditSceneButton = Html.ref('PanelText.edit-scene', 'button');

const NO_LINE = { characterId: null, text: '', noSpeaker: false, empty: false };

const focus = (target: Focus) => {
	switch (target._tag) {
		case 'Button':
			return HtmlCommand.focus(
				buttonRef(target.kind, target.button, target.index),
				() => Component.noop,
			);
		case 'Heading':
			return HtmlCommand.focus(HEADINGS[target.kind], () => Component.noop);
		case 'NewLine':
			return HtmlCommand.focus(NewLineField, () => Component.noop);
		case 'Scene':
			return HtmlCommand.focus(EditSceneButton, () => Component.noop);
		default:
			return null;
	}
};

/** The words each kind of text uses, built per draw so they follow the language. */
const WORDS = {
	caption: {
		label: m.captionNumber,
		edit: m.editCaption,
		remove: m.deleteCaption,
		up: m.moveCaptionUp,
		down: m.moveCaptionDown,
	},
	line: {
		label: m.lineNumber,
		edit: m.editLine,
		remove: m.deleteLine,
		up: m.moveLineUp,
		down: m.moveLineDown,
	},
} as const;

const countOf = (panel: Panel, kind: PanelTextKind) =>
	kind === 'caption' ? panel.captions.length : panel.dialogue.length;

/**
 * Where focus goes after an edit: a removed text's place goes to the text that took it, else
 * the one before it, else the heading (REQ-225); a moved one keeps its button if it still has
 * one; an edited one goes back to its Edit button.
 */
export const focusAfter = (count: number, change: PanelTextChange): Focus => {
	if (change._tag === 'AddCaption') {
		return { _tag: 'NewCaption' };
	}
	if (change._tag === 'AddLine') {
		return { _tag: 'NewLine' };
	}
	if (change._tag === 'SetScene') {
		return { _tag: 'Scene' };
	}
	const { kind, index } = change;
	if (change._tag === 'Edit') {
		return { _tag: 'Button', kind, button: 'edit', index };
	}
	if (change._tag === 'Move') {
		const to = index + change.by;
		const button = change.by === -1 ? (to > 0 ? 'up' : 'down') : to < count - 1 ? 'down' : 'up';
		return { _tag: 'Button', kind, button, index: to };
	}
	const left = count - 1;
	return left === 0
		? { _tag: 'Heading', kind }
		: { _tag: 'Button', kind, button: 'delete', index: Math.min(index, left - 1) };
};

/**
 * A panel's captions and dialogue in the inspector, each edited, moved and removed in place,
 * with "Add caption", the AI's description of the scene folded, and the setting as chips
 * (docs/v2/ux-proposal.md, "Inspector"). Each edit is one write.
 */
export const PanelTextNoDeps = Html.component({
	name: 'PanelText',
	props: Schema.Struct({ comic: ComicSchema, panelId: Schema.String }),
	model: PanelTextModel,
	message: PanelTextMessage,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: (): PanelTextModel => ({
		editing: null,
		newCaption: '',
		newCaptionEmpty: false,
		saving: false,
		failed: false,
		sceneOpen: false,
		newLine: NO_LINE,
		speakersOpen: false,
		scene: null,
	}),
	update: (() => {
		/** Keeps one edit, unless one is being kept; focus moves once it is. */
		const keep = (
			$: { model: PanelTextModel; props: { comic: Comic; panelId: string } },
			change: PanelTextChange,
		) => {
			const panel = $.props.comic.panels.find(({ id }) => id === $.props.panelId);
			const target = focusAfter(
				panel && 'kind' in change ? countOf(panel, change.kind) : 0,
				change,
			);
			return ChangePanelText.make({
				comicId: $.props.comic.id,
				panelId: $.props.panelId,
				change,
			}).pipe(
				Command.match({
					onSuccess: () => PanelTextMessage.Kept({ focus: target }),
					onFailure: () => PanelTextMessage.FailedChange(),
				}),
				// The comic has the edit before focus moves to where it leaves things.
				Command.afterRefetch('10 seconds'),
			);
		};
		return {
			StartedEdit: ($, { kind, index }) => {
				const panel = $.props.comic.panels.find(({ id }) => id === $.props.panelId);
				const text = kind === 'caption' ? panel?.captions[index] : panel?.dialogue[index]?.text;
				if ($.model.saving || text === undefined) {
					return $.model;
				}
				return $.evolve({ editing: () => ({ kind, index, text, empty: false }) }).run(
					HtmlCommand.focus(EditField, () => Component.noop),
				);
			},
			ChangedEdit: ($, { text }) =>
				$.evolve({ editing: (editing) => editing && { ...editing, text, empty: false } }),
			CancelledEdit: ($) => {
				const editing = $.model.editing;
				return editing
					? $.evolve({ editing: () => null }).run(
							HtmlCommand.focus(
								buttonRef(editing.kind, 'edit', editing.index),
								() => Component.noop,
							),
						)
					: $.model;
			},
			SubmittedEdit: ($) => {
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
			},
			ChangedNewCaption: ($, { text }) =>
				$.evolve({ newCaption: () => text, newCaptionEmpty: () => false }),
			SubmittedNewCaption: ($) => {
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
			},
			Removed: ($, { kind, index }) =>
				$.model.saving
					? $.model
					: $.evolve({ saving: () => true, failed: () => false, editing: () => null }).run(
							keep($, { _tag: 'Remove', kind, index }),
						),
			Moved: ($, { kind, index, by }) =>
				$.model.saving
					? $.model
					: $.evolve({ saving: () => true, failed: () => false, editing: () => null }).run(
							keep($, { _tag: 'Move', kind, index, by }),
						),
			Kept: ($, { focus: target }) => {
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
				return command ? done.run(command) : done;
			},
			FailedChange: ($) => $.evolve({ saving: () => false, failed: () => true }),
			ToggledScene: ($, { open }) => $.evolve({ sceneOpen: () => open }),
			OpenedSpeakers: ($) => $.evolve({ speakersOpen: () => true }),
			ClosedSpeakers: ($) => $.evolve({ speakersOpen: () => false }),
			PickedSpeaker: ($, { characterId }) =>
				$.evolve({
					speakersOpen: () => false,
					newLine: (line) => ({ ...line, characterId, noSpeaker: false }),
				}),
			ChangedNewLine: ($, { text }) =>
				$.evolve({ newLine: (line) => ({ ...line, text, empty: false }) }),
			SubmittedNewLine: ($) => {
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
			},
			StartedScene: ($) => {
				const panel = $.props.comic.panels.find(({ id }) => id === $.props.panelId);
				return panel === undefined || $.model.saving
					? $.model
					: $.evolve({ scene: () => ({ text: panel.visualDescription, empty: false }) }).run(
							HtmlCommand.focus(SceneField, () => Component.noop),
						);
			},
			ChangedScene: ($, { text }) =>
				$.evolve({ scene: (scene) => scene && { text, empty: false } }),
			CancelledScene: ($) =>
				$.evolve({ scene: () => null }).run(
					HtmlCommand.focus(EditSceneButton, () => Component.noop),
				),
			SubmittedScene: ($) => {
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
			},
		};
	})(),
	view: (h, model) => {
		const { comic, panelId } = h.props;
		const panel = comic.panels.find(({ id }) => id === panelId);
		if (!panel) {
			return h.div.attr('hidden', '');
		}
		const names = new Map(comic.characters.map(({ id, name }) => [id, name]));

		// Each speaker's head from this panel's current image, beside their lines (REQ-018). An
		// uploaded image has no crops, so the replaced image's heads don't show (REQ-584-4); a
		// panel saved before crops were listed matches them by panel.
		const headOf = (characterId: string) => {
			const current = panel.imageCropIds;
			const crop = comic.characters
				.find(({ id }) => id === characterId)
				?.images.find((image) =>
					current ? current.includes(image.id) : image.panelId === panel.id,
				);
			return crop
				? h.span.class(styles.head).children(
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
		};

		/** One caption or line: its text and buttons, or the field that edits it. */
		const row = (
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
				const fieldId = `panel-text-${kind}-${index}`;
				const errorId = `${fieldId}-error`;
				return h.form
					.class(styles.textEdit)
					.attr('novalidate', '')
					.on('submit', PanelTextMessage.SubmittedEdit())
					.children(
						h.label.class(styles.label).attr('for', fieldId).children(words.label({ number })),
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
							? h.p.class(styles.error).attr('id', errorId).children(m.textEmpty())
							: null,
						h.div
							.class(styles.textActions)
							.children(
								h.button.class(styles.small).attr('type', 'submit').children(m.save()),
								h.button
									.class(styles.small)
									.attr('type', 'button')
									.on('click', PanelTextMessage.CancelledEdit())
									.children(m.cancel()),
							),
					);
			}
			const button = (name: Button, label: string, visible: string, message: PanelTextMessage) =>
				h.button
					.class(styles.small)
					.ref(buttonRef(kind, name, index))
					.attrs({ type: 'button', 'aria-label': label })
					.on('click', message)
					.children(visible);
			return h.div
				.class(styles.textRow)
				.children(
					text,
					h.div
						.class(styles.textActions)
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
						),
				);
		};

		const heading = (kind: PanelTextKind) =>
			h.h2
				.class(styles.heading)
				.ref(HEADINGS[kind])
				.attrs({ id: `panel-text-${kind}-heading`, tabindex: '-1' })
				.children(kind === 'caption' ? m.captions() : m.dialogue());

		const newCaptionError = 'panel-text-new-caption-error';
		const setting = settingOf(panel);

		// A written comic's new line: who says it, from its characters, and what (REQ-524-4).
		const { newLine } = model;
		const speakers = comic.characters.map(({ id, name }) => ({ value: id, label: name }));
		const lineErrors = [
			newLine.noSpeaker ? 'panel-text-speaker-error' : null,
			newLine.empty ? 'panel-text-new-line-error' : null,
		].filter((id) => id !== null);
		const addLine = !comic.written
			? null
			: speakers.length === 0
				? h.p.class(styles.hint).children(m.addCharacterFirst())
				: h.form
						.class(styles.textEdit)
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
									h.div.class(styles.field).children(
										select.label(h.div.class(styles.label)).children(m.speaker()),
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
													.class(styles.error)
													.attr('id', 'panel-text-speaker-error')
													.children(m.speakerMissing())
											: null,
										select
											.positioner(h.div)
											.children(
												select
													.popup(h.div.class(styles.options))
													.children(
														model.speakersOpen &&
															speakers.map((item) =>
																select
																	.item({ element: h.div.class(styles.option), value: item.value })
																	.children(select.itemText(h.div).children(item.label)),
															),
													),
											),
									),
							}),
							h.label.class(styles.label).attr('for', 'panel-text-new-line').children(m.newLine()),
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
										.class(styles.error)
										.attr('id', 'panel-text-new-line-error')
										.children(m.textEmpty())
								: null,
							h.button
								.class(styles.small)
								.attrs({
									type: 'submit',
									...(lineErrors.length > 0 && { 'aria-describedby': lineErrors.join(' ') }),
								})
								.children(m.addLine()),
						);

		// A written comic's scene is the user's to edit (REQ-524-5); a generated one's is the AI's.
		const sceneView = !comic.written
			? Collapsible(h, {
					props: { open: model.sceneOpen },
					onEmit: {
						Toggled: ({ open }) => PanelTextMessage.ToggledScene({ open }),
						Settled: () => undefined,
					},
					view: (parts) =>
						parts
							.root(h.div.class(styles.scene))
							.children(
								parts.trigger(h.button.class(styles.small)).children(m.sceneByAi()),
								parts.panel(h.p.class(styles.sceneText))?.children(panel.visualDescription),
							),
				})
			: h.section.attr('aria-labelledby', 'panel-text-scene').children(
					h.h2.class(styles.heading).attr('id', 'panel-text-scene').children(m.scene()),
					model.scene === null
						? h.div
								.class(styles.textRow)
								.children(
									h.p.class(styles.sceneText).children(panel.visualDescription),
									h.button
										.class(styles.small)
										.ref(EditSceneButton)
										.attr('type', 'button')
										.on('click', PanelTextMessage.StartedScene())
										.children(m.editScene()),
								)
						: h.form
								.class(styles.textEdit)
								.attr('novalidate', '')
								.on('submit', PanelTextMessage.SubmittedScene())
								.children(
									h.label
										.class(styles.label)
										.attr('for', 'panel-text-scene-field')
										.children(m.whatHappens()),
									h.textarea
										.class(kit.textarea)
										.ref(SceneField)
										.attrs({
											id: 'panel-text-scene-field',
											rows: '3',
											...(model.scene.empty
												? {
														'aria-invalid': 'true',
														'aria-describedby': 'panel-text-scene-error',
													}
												: {}),
										})
										.value(model.scene.text)
										.on('input', ({ value }) => PanelTextMessage.ChangedScene({ text: value }))
										.on('keydown', ({ key }) =>
											key === 'Escape' ? PanelTextMessage.CancelledScene() : undefined,
										),
									model.scene.empty
										? h.p
												.class(styles.error)
												.attr('id', 'panel-text-scene-error')
												.children(m.sceneEmpty())
										: null,
									h.div
										.class(styles.textActions)
										.children(
											h.button.class(styles.small).attr('type', 'submit').children(m.save()),
											h.button
												.class(styles.small)
												.attr('type', 'button')
												.on('click', PanelTextMessage.CancelledScene())
												.children(m.cancel()),
										),
								),
				);

		return h.div.class(styles.panelText).children(
			heading('caption'),
			panel.captions.length === 0
				? h.p.class(styles.hint).children(m.noCaptions())
				: h.ul
						.class(styles.lines)
						.attr('aria-labelledby', 'panel-text-caption-heading')
						.children(
							panel.captions.map((caption, index) =>
								h.li
									.key(`caption-${index}`)
									.children(row('caption', index, panel.captions.length, h.span.children(caption))),
							),
						),
			h.form
				.class(styles.textEdit)
				.attr('novalidate', '')
				.on('submit', PanelTextMessage.SubmittedNewCaption())
				.children(
					h.label
						.class(styles.label)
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
						? h.p.class(styles.error).attr('id', newCaptionError).children(m.captionEmpty())
						: null,
					h.button.class(styles.small).attr('type', 'submit').children(m.addCaption()),
				),
			heading('line'),
			panel.dialogue.length === 0
				? h.p.class(styles.hint).children(m.noDialogue())
				: h.ul
						.class(styles.lines)
						.attr('aria-labelledby', 'panel-text-line-heading')
						.children(
							panel.dialogue.map((line, index) =>
								h.li
									.key(`line-${index}`)
									.class(styles.line)
									.children(
										headOf(line.characterId),
										row(
											'line',
											index,
											panel.dialogue.length,
											h.span.children(
												h.span.class(styles.speaker).children(names.get(line.characterId) ?? ''),
												' ',
												line.text,
											),
										),
									),
							),
						),
			addLine,
			model.failed
				? h.p.class(styles.error).attr('role', 'alert').children(m.textNotSaved())
				: null,
			sceneView,
			// A written comic has no setting: its panels have no time, place or season (REQ-524-2).
			setting.length === 0 || comic.written
				? null
				: h.section
						.attr('aria-labelledby', 'panel-text-setting')
						.children(
							h.h2.class(styles.heading).attr('id', 'panel-text-setting').children(m.setting()),
							h.dl
								.class(styles.chips)
								.children(
									setting.map(({ key, label, value }) =>
										h.div
											.key(key)
											.class(styles.chip)
											.children(h.dt.children(label()), h.dd.children(value())),
									),
								),
						),
		);
	},
});

export const PanelText = PanelTextNoDeps.pipe(Component.provide(ChangePanelText.layer));
