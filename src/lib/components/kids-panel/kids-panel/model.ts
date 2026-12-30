// The kids panel screen's Model and Messages, and its definition, which its handlers and the parts of its view are written with.
import { Schema } from 'effect';
import { Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { PanelTextKindSchema } from '#lib/features/panels/contracts/panel-text.ts';
import { type Comic, ComicSchema, type Panel } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';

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

/** A kept line or box of words being typed in: its draft, kept when the field is left. */
const EditingTextSchema = Schema.Struct({
	kind: PanelTextKindSchema,
	index: Schema.Number,
	text: Schema.String,
});

export const KidsPanelModel = Schema.Struct({
	/** The scene as typed, kept after a pause in typing and when the field is left. */
	scene: Schema.String,
	newCharacter: Schema.NullOr(NewCharacterSchema),
	newText: Schema.NullOr(NewTextSchema),
	/** The kept text being typed in, so a redraw during typing keeps what the child has typed. */
	editing: Schema.NullOr(EditingTextSchema),
	/** A new panel is being added, so another waits (REQ-032). */
	addingPanel: Schema.Boolean,
	/** The last change wasn't kept; it says so until the next one. */
	failed: Schema.Boolean,
});
export type KidsPanelModel = typeof KidsPanelModel.Type;

/** Where focus goes once a change is kept. */
const FocusAfterSchema = Schema.Literals(['none', 'addSpeech', 'addBox', 'speechHeading']);
export type FocusAfter = typeof FocusAfterSchema.Type;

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
	ChangedEditText: { kind: PanelTextKindSchema, index: Schema.Number, text: Schema.String },
	EditedText: { kind: PanelTextKindSchema, index: Schema.Number, text: Schema.String },
	EditKept: {},
	RemovedText: { kind: PanelTextKindSchema, index: Schema.Number },
	Kept: { focus: FocusAfterSchema },
	FailedChange: {},
	RequestedNewPanel: {},
	AddedPanel: { panelId: Schema.String },
});

/** The panel the screen shows, with its number from 1. */
export const placeOf = (comic: Comic, panelId: string) => {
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
export const castOf = (comic: Comic, panel: Panel) =>
	comic.characters.filter(({ id }) => panel.characterIds?.includes(id));

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const KidsPanelDef = Html.component({
	name: 'KidsPanel',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema, panelId: Schema.String }),
	model: KidsPanelModel,
	message: KidsPanelMessage,
	// The App holds the picture, so a drawing goes on between panels (#738, REQ-301-4).
	slots: ['panelImage'],
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
});

export const noop = () => Component.noop;
