import { Layer, Schema } from 'effect';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { RadioGroup, Toggle } from 'effect/ui/kit';
import { CharacterInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { storyWords } from '#lib/features/comics/story-words.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import {
	AddKidsCharacter,
	AddKidsPanel,
	SaveKidsScene,
	SetPanelCast,
} from '#lib/features/panels/client/kids-panel.ts';
import {
	type PanelTextChange,
	PanelTextChangeSchema,
	type PanelTextKind,
	PanelTextKindSchema,
} from '#lib/features/panels/contracts/panel-text.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { type Comic, ComicSchema, type Panel } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './kids-panel.module.css';
import kit from '../kit/controls.module.css';
import { icon } from '../icon/icon';
import { Plus } from 'lucide';

const Navigation = Router.navigable(AppRoute);

const SceneField = Html.ref('KidsPanel.scene', 'textarea');
const NewCharacterButton = Html.ref('KidsPanel.newCharacter', 'button');
const CharacterNameField = Html.ref('KidsPanel.characterName', 'input');
const CharacterLookField = Html.ref('KidsPanel.characterLook', 'textarea');
const CastToggle = Html.ref('KidsPanel.cast', 'button');
const AddSpeechButton = Html.ref('KidsPanel.addSpeech', 'button');
const SpeechField = Html.ref('KidsPanel.speech', 'input');
const AddBoxButton = Html.ref('KidsPanel.addBox', 'button');
const BoxField = Html.ref('KidsPanel.box', 'input');
const SpeechHeading = Html.ref('KidsPanel.speechHeading', 'h2');

const noop = () => Component.noop;

/** A new character being written on this panel: name, look, and whether Add was pressed. */
const NewCharacterSchema = Schema.Struct({
	name: Schema.String,
	look: Schema.String,
	checked: Schema.Boolean,
});

/** A new line or box of words being written; a line also has who says it. */
const NewTextSchema = Schema.Struct({
	kind: PanelTextKindSchema,
	characterId: Schema.NullOr(Schema.String),
	text: Schema.String,
	empty: Schema.Boolean,
});

const KidsPanelModel = Schema.Struct({
	/** The scene as typed, kept after a pause in typing and when the field is left. */
	scene: Schema.String,
	newCharacter: Schema.NullOr(NewCharacterSchema),
	newText: Schema.NullOr(NewTextSchema),
	/** A new panel is being added, so another waits (REQ-032). */
	addingPanel: Schema.Boolean,
	/** The last change wasn't kept; it says so until the next one. */
	failed: Schema.Boolean,
});

/** Where focus goes once a change is kept. */
const FocusAfterSchema = Schema.Literals(['none', 'addSpeech', 'addBox', 'speechHeading']);
type FocusAfter = typeof FocusAfterSchema.Type;

export const KidsPanelMessage = UiSchema.TaggedEnum({
	ChangedScene: { text: Schema.String },
	LeftScene: {},
	ToggledCast: { characterId: Schema.String, pressed: Schema.Boolean },
	OpenedNewCharacter: {},
	ChangedCharacterName: { text: Schema.String },
	ChangedCharacterLook: { text: Schema.String },
	SubmittedCharacter: {},
	CancelledCharacter: {},
	AddedCharacter: {},
	OpenedNewText: { kind: PanelTextKindSchema },
	PickedSpeaker: { characterId: Schema.String },
	ChangedNewText: { text: Schema.String },
	SubmittedNewText: {},
	CancelledNewText: {},
	EditedText: { kind: PanelTextKindSchema, index: Schema.Number, text: Schema.String },
	RemovedText: { kind: PanelTextKindSchema, index: Schema.Number },
	Kept: { focus: FocusAfterSchema },
	FailedChange: {},
	RequestedNewPanel: {},
	AddedPanel: { panelId: Schema.String },
});

/** The panel the screen shows, with its number from 1. */
const placeOf = (comic: Comic, panelId: string) => {
	const index = comic.panels.findIndex(({ id }) => id === panelId);
	const panel = comic.panels[index];
	return panel ? { panel, index } : null;
};

/** The comic as the child sees it now: the panel's scene as typed, kept or not yet. */
export const withScene = (comic: Comic, panelId: string, scene: string): Comic => ({
	...comic,
	panels: comic.panels.map((panel) =>
		panel.id === panelId ? { ...panel, visualDescription: scene } : panel,
	),
});

/** Who is in the panel: its characters, in the comic's order. */
const castOf = (comic: Comic, panel: Panel) =>
	comic.characters.filter(({ id }) => panel.characterIds?.includes(id));

/** Who says a new line at first: the first character in the panel, else the comic's first. */
const firstSpeaker = (comic: Comic, panel: Panel) =>
	(castOf(comic, panel)[0] ?? comic.characters[0])?.id ?? null;

const focusAfter = (focus: FocusAfter) => {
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

/**
 * A kids comic's panel screen (docs/v2/ux-proposal.md, "Writing a panel"): write first, then
 * draw. Three numbered steps (what happens, who is in it, what they say), the word count, the
 * picture beside them, and the way to the panels before and after. Each change is one write.
 */
export const KidsPanelNoDeps = Html.component({
	name: 'KidsPanel',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema, panelId: Schema.String }),
	model: KidsPanelModel,
	message: KidsPanelMessage,
	// The App holds the picture, so a drawing goes on between panels (#738, REQ-301-4).
	slots: ['panelImage'],
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: ($) => ({
		scene: placeOf($.props.comic, $.props.panelId)?.panel.visualDescription ?? '',
		newCharacter: null,
		newText: null,
		addingPanel: false,
		failed: false,
	}),
	update: {
		// Kept once typing pauses: the word count and Draw my picture follow the stored words.
		ChangedScene: ($, { text }) =>
			$.evolve({ scene: text }).run(
				SaveKidsScene.make({
					comicId: $.props.comic.id,
					panelId: $.props.panelId,
					scene: text,
					pause: true,
				}).pipe(
					Command.match({
						onSuccess: () => KidsPanelMessage.Kept({ focus: 'none' }),
						onFailure: () => KidsPanelMessage.FailedChange(),
					}),
				),
			),
		// Leaving the field keeps it at once, replacing a save still waiting for the pause.
		LeftScene: ($) =>
			$.run(
				SaveKidsScene.make({
					comicId: $.props.comic.id,
					panelId: $.props.panelId,
					scene: $.model.scene,
					pause: false,
				}).pipe(
					Command.match({
						onSuccess: () => KidsPanelMessage.Kept({ focus: 'none' }),
						onFailure: () => KidsPanelMessage.FailedChange(),
					}),
				),
			),
		ToggledCast: ($, { characterId, pressed }) => {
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
		},
		OpenedNewCharacter: ($) =>
			$.evolve({ newCharacter: () => ({ name: '', look: '', checked: false }) }).run(
				HtmlCommand.focus(CharacterNameField, noop),
			),
		ChangedCharacterName: ($, { text }) =>
			$.evolve({ newCharacter: (draft) => draft && { ...draft, name: text } }),
		ChangedCharacterLook: ($, { text }) =>
			$.evolve({ newCharacter: (draft) => draft && { ...draft, look: text } }),
		CancelledCharacter: ($) =>
			$.evolve({ newCharacter: () => null }).run(HtmlCommand.focus(NewCharacterButton, noop)),
		SubmittedCharacter: ($) => {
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
		},
		// Focus goes to the new character's toggle, in the panel already.
		AddedCharacter: ($) => {
			const added = $.props.comic.characters.at(-1);
			return $.evolve({ newCharacter: () => null, failed: false }).run(
				added
					? HtmlCommand.focus(CastToggle.at(added.id), noop)
					: HtmlCommand.focus(NewCharacterButton, noop),
			);
		},
		OpenedNewText: ($, { kind }) => {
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
		},
		PickedSpeaker: ($, { characterId }) =>
			$.evolve({ newText: (draft) => draft && { ...draft, characterId } }),
		ChangedNewText: ($, { text }) =>
			$.evolve({ newText: (draft) => draft && { ...draft, text, empty: false } }),
		CancelledNewText: ($) => {
			const kind = $.model.newText?.kind;
			return $.evolve({ newText: () => null }).run(
				kind === 'line'
					? HtmlCommand.focus(AddSpeechButton, noop)
					: HtmlCommand.focus(AddBoxButton, noop),
			);
		},
		SubmittedNewText: ($) => {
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
		},
		// An emptied text keeps its words: removing is its own button.
		EditedText: ($, { kind, index, text }) => {
			const change = Schema.decodeUnknownOption(PanelTextChangeSchema)({
				_tag: 'Edit',
				kind,
				index,
				text,
			});
			return change._tag === 'None'
				? $.model
				: $.run(changeText($.props.comic.id, $.props.panelId, change.value, 'none'));
		},
		// The removed text's button goes, so focus goes to the step's heading (forms.md).
		RemovedText: ($, { kind, index }) =>
			$.run(
				changeText(
					$.props.comic.id,
					$.props.panelId,
					{ _tag: 'Remove', kind, index },
					'speechHeading',
				),
			),
		Kept: ($, { focus }) => {
			const target = focusAfter(focus);
			const kept = $.evolve({ failed: false });
			return target === null ? kept : kept.run(target);
		},
		FailedChange: ($) => $.evolve({ failed: true }),
		// A new panel goes right after this one, and opens.
		RequestedNewPanel: ($) => {
			const place = placeOf($.props.comic, $.props.panelId);
			if ($.model.addingPanel || place === null) {
				return $.model;
			}
			return $.evolve({ addingPanel: true }).run(
				AddKidsPanel.make({ comicId: $.props.comic.id, index: place.index + 1 }).pipe(
					Command.match({
						onSuccess: (panelId) => KidsPanelMessage.AddedPanel({ panelId }),
						onFailure: () => KidsPanelMessage.FailedChange(),
					}),
					// The library has the panel before its address opens, so it is found.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		AddedPanel: ($, { panelId }) =>
			$.evolve({ addingPanel: false }).run(
				Navigation.Panel.push({ params: { comicId: $.props.comic.id, panelId } }).pipe(
					Command.asNoop,
				),
			),
	},
	head: ($) => {
		const place = placeOf($.props.comic, $.props.panelId);
		return [
			Head.title(
				place
					? m.kidsPanelHeading({
							title: $.props.title,
							number: place.index + 1,
							count: $.props.comic.panels.length,
						})
					: $.props.title,
			),
		];
	},
	view: (h, model) => {
		const { comic, panelId, title } = h.props;
		const place = placeOf(comic, panelId);
		if (place === null) {
			return h.div.attr('hidden', '');
		}
		const { panel, index } = place;
		const count = comic.panels.length;
		const words = storyWords(withScene(comic, panelId, model.scene));
		const previous = comic.panels[index - 1];
		const next = comic.panels[index + 1];
		const panelHref = (id: string) =>
			AppRoute.Panel.href({ params: { comicId: comic.id, panelId: id } });

		const bar = h.div.class(styles.bar).children(
			h.a.class(kit.button).attr('href', AppRoute.Library.href()).children(m.library()),
			h.h1.class(styles.heading).children(m.kidsPanelHeading({ title, number: index + 1, count })),
			h.a
				.class(kit.button)
				.attr('href', AppRoute.Reader.href({ params: { comicId: comic.id } }))
				.children(m.kidsReadMyComic()),
		);

		// 1. What happens: the scene, with questions to think about under it.
		const sceneStep = h.section
			.class(styles.step)
			.attr('aria-labelledby', 'kids-scene-title')
			.children(
				h.h2
					.class(styles.stepTitle)
					.attr('id', 'kids-scene-title')
					.children(h.label.attr('for', 'kids-scene').children(m.kidsStepScene())),
				h.textarea
					.class(kit.textarea)
					.ref(SceneField)
					.attrs({ id: 'kids-scene', rows: '4', 'aria-describedby': 'kids-scene-questions' })
					.value(model.scene)
					.on('input', ({ value }) => KidsPanelMessage.ChangedScene({ text: value }))
					.on('change', KidsPanelMessage.LeftScene()),
				h.p.class(styles.hint).attr('id', 'kids-scene-questions').children(m.kidsSceneQuestions()),
			);

		const draft = model.newCharacter;
		const nameMissing = draft !== null && draft.checked && draft.name.trim() === '';
		const lookMissing = draft !== null && draft.checked && draft.look.trim() === '';
		const characterForm =
			draft === null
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
							h.label
								.class(styles.label)
								.attr('for', 'kids-new-look')
								.children(m.kidsCharacterLook()),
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

		// 2. Who is in it: a toggle per character, and a new one written here.
		const castStep = h.section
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
				characterForm,
			);

		const nameOf = (characterId: string) =>
			comic.characters.find(({ id }) => id === characterId)?.name ?? '';

		/** A kept line or box of words: its words to change, and Remove. */
		const textRow = (
			kind: PanelTextKind,
			index: number,
			label: string,
			text: string,
			remove: string,
		) => {
			const id = `kids-${kind}-${index}`;
			return h.div
				.key(`${kind}-${index}-${text}`)
				.class(styles.textRow)
				.children(
					h.label.class(styles.rowLabel).attr('for', id).children(label),
					h.input
						.class(kit.field)
						.attrs({ id, type: 'text' })
						.value(text)
						.on('change', ({ value }) => KidsPanelMessage.EditedText({ kind, index, text: value })),
					h.button
						.class(kit.button)
						.attr('type', 'button')
						.on('click', KidsPanelMessage.RemovedText({ kind, index }))
						.children(remove),
				);
		};

		const newText = model.newText;
		const speakers = castOf(comic, panel).length > 0 ? castOf(comic, panel) : comic.characters;
		const newTextForm =
			newText === null
				? null
				: h.div.class(styles.newForm).children(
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
											h.span
												.class(styles.label)
												.attr('id', 'kids-speaker-label')
												.children(m.kidsWhoSays()),
											group
												.root(
													h.div.class(styles.chips).attr('aria-labelledby', 'kids-speaker-label'),
												)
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
								? h.p
										.class(styles.error)
										.attr('id', 'kids-new-text-error')
										.children(newText.kind === 'line' ? m.kidsSpeechMissing() : m.kidsBoxMissing())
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

		// 3. What they say: speech and boxes of words, typed by the child.
		const speechStep = h.section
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
						'line',
						lineIndex,
						m.kidsSpeechOf({ name: nameOf(line.characterId) }),
						line.text,
						m.kidsRemoveSpeech({ name: nameOf(line.characterId) }),
					),
				),
				panel.captions.map((caption, captionIndex) =>
					textRow(
						'caption',
						captionIndex,
						m.kidsBoxNumber({ number: captionIndex + 1 }),
						caption,
						m.kidsRemoveBox({ number: captionIndex + 1 }),
					),
				),
				newTextForm,
				newText === null
					? h.div.class(styles.actions).children(
							comic.characters.length > 0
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
						)
					: null,
			);

		const nav = h.nav
			.class(styles.nav)
			.attr('aria-label', m.kidsPanels())
			.children(
				// Panel 1's previous is the cover screen (#758).
				h.a
					.class(kit.button)
					.attr(
						'href',
						previous
							? panelHref(previous.id)
							: AppRoute.Comic.href({ params: { comicId: comic.id } }),
					)
					.children(m.kidsPreviousPanel()),
				h.button
					.class(kit.button)
					.attr('type', 'button')
					.disabled(model.addingPanel)
					.on('click', KidsPanelMessage.RequestedNewPanel())
					.children(m.kidsNewPanel()),
				next
					? h.a.class(kit.button).attr('href', panelHref(next.id)).children(m.kidsNextPanel())
					: h.span,
			);

		return h.div
			.class(styles.root)
			.children(
				bar,
				model.failed
					? h.p.class(styles.error).attr('role', 'alert').children(m.textNotSaved())
					: null,
				h.div
					.class(styles.columns)
					.children(
						h.div.class(styles.picture).children(h.slots.panelImage),
						h.div
							.class(styles.steps)
							.children(
								sceneStep,
								castStep,
								speechStep,
								h.p
									.class(styles.words)
									.children(
										words === 1 ? m.kidsStoryWordsOne() : m.kidsStoryWordsMany({ count: words }),
									),
							),
					),
				nav,
			);
	},
});

export const KidsPanel = KidsPanelNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			SaveKidsScene.layer,
			SetPanelCast.layer,
			AddKidsCharacter.layer,
			AddKidsPanel.layer,
			ChangePanelText.layer,
		),
	),
);
