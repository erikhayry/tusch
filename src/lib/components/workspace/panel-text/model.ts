// The panel text's Model, Messages and definition.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { TextStepSchema } from '#lib/features/comics/client/text-history.ts';
import { PanelTextKindSchema } from '#lib/features/panels/contracts/panel-text.ts';
import {
	SuggestedTextSchema,
	TextSuggestionSchema,
} from '#lib/features/panels/contracts/text-suggestions.ts';
import { ComicSchema } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';

/** The button a text's row has: each is named for its text, as "Delete caption 2". */
const ButtonSchema = Schema.Literals(['edit', 'delete', 'up', 'down', 'suggest']);
export type Button = typeof ButtonSchema.Type;

/** Where focus goes once an edit is kept (docs/rules/forms.md, REQ-225). */
const FocusSchema = Schema.TaggedUnion({
	Button: { kind: PanelTextKindSchema, button: ButtonSchema, index: Schema.Number },
	Heading: { kind: PanelTextKindSchema },
	/** Focus stays in the new caption field, which empties. */
	NewCaption: {},
	/** Focus stays in the new line's text field, which empties (REQ-524-4). */
	NewLine: {},
	/** Focus stays in the scene's field once it is kept (REQ-524-5, #801). */
	Scene: {},
});
export type Focus = typeof FocusSchema.Type;

/** The text suggestions are for: a caption or a line by its place; the scene's place is 0. */
const SuggestedPlaceSchema = Schema.Struct({ kind: SuggestedTextSchema, index: Schema.Number });
export type SuggestedPlace = typeof SuggestedPlaceSchema.Type;

export const PanelTextMessage = UiSchema.TaggedEnum({
	StartedEdit: { kind: PanelTextKindSchema, index: Schema.Number },
	ChangedEdit: { text: Schema.String },
	CancelledEdit: {},
	SubmittedEdit: {},
	ChangedNewCaption: { text: Schema.String },
	SubmittedNewCaption: {},
	Removed: { kind: PanelTextKindSchema, index: Schema.Number },
	Moved: { kind: PanelTextKindSchema, index: Schema.Number, by: Schema.Literals([-1, 1]) },
	Kept: { focus: FocusSchema, step: Schema.NullOr(TextStepSchema) },
	FailedChange: {},
	OpenedSpeakers: {},
	ClosedSpeakers: {},
	PickedSpeaker: { characterId: Schema.String },
	ChangedNewLine: { text: Schema.String },
	SubmittedNewLine: {},
	ChangedScene: { text: Schema.String },
	CancelledScene: {},
	SubmittedScene: {},
	PressedSuggest: SuggestedPlaceSchema.fields,
	GotSuggestions: { suggestions: Schema.Array(TextSuggestionSchema) },
	FailedSuggestions: { reason: GenerationFailureReasonSchema },
	SavedNewKey: {},
	PickedSuggestion: { at: Schema.Number },
	ClosedSuggestions: {},
});
export type PanelTextMessage = typeof PanelTextMessage.Type;

/** A change was kept: the editor records it as a step of Undo (#808). */
export const PanelTextEvents = UiSchema.TaggedEnum({
	Changed: { step: TextStepSchema },
});

export const PanelTextModel = Schema.Struct({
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
	/**
	 * The text the AI was asked for other ways to say (#887): being asked, answered (with none,
	 * when it had none) or failed.
	 */
	suggesting: Schema.NullOr(
		Schema.Struct({
			place: SuggestedPlaceSchema,
			asking: Schema.Boolean,
			suggestions: Schema.Array(TextSuggestionSchema),
			failure: Schema.NullOr(GenerationFailureReasonSchema),
		}),
	),
});
export type PanelTextModel = typeof PanelTextModel.Type;

export const NO_LINE = { characterId: null, text: '', noSpeaker: false, empty: false };

/** The panel text's definition, which its handlers and the parts of its view are written with. */
export const PanelTextDef = Html.component({
	name: 'PanelText',
	props: Schema.Struct({ comic: ComicSchema, panelId: Schema.String }),
	model: PanelTextModel,
	message: PanelTextMessage,
	events: PanelTextEvents,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
});
