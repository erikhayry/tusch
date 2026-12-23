// The Cast tab's Model, Messages and definition.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { type CharacterBoxes, type Comic, ComicSchema } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';

export type Character = Comic['characters'][number];
export type Box = CharacterBoxes['head'];

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

export const CastModel = Schema.Struct({
	/** The crop the inspector shows, by its character image's id. */
	inspecting: Schema.NullOr(Schema.String),
	/** The head box moved by keyboard and not saved yet. */
	box: Schema.NullOr(
		Schema.Struct({
			x: Schema.Number,
			y: Schema.Number,
			width: Schema.Number,
			height: Schema.Number,
		}),
	),
	/** A crop fix running, or why it failed (REQ-219-4). */
	fix: Schema.NullOr(
		Schema.Struct({ imageId: Schema.String, failure: Schema.NullOr(FailureSchema) }),
	),
	/** Counts fixes, so each card starts its clock at 0:00. */
	runs: Schema.Number,
	/** "Not this character" asks first (REQ-497-1). */
	confirming: Schema.Boolean,
	/** A local change running: undo, removal or saving the box. */
	changing: Schema.Boolean,
	/** The last local change that failed; it says so until the next one. */
	changeFailed: Schema.Boolean,
});
export type CastModel = typeof CastModel.Type;

export const CastMessage = UiSchema.TaggedEnum({
	OpenedCrop: { imageId: Schema.String },
	ClosedCrop: {},
	PressedFix: {},
	Fixed: {},
	FixFailed: FailureSchema.fields,
	CancelledFix: {},
	ClosedFixFailure: {},
	PressedUndo: {},
	Undone: {},
	PressedNotThis: {},
	CancelledNotThis: {},
	ConfirmedNotThis: {},
	Removed: { characterId: Schema.String },
	MovedBox: { dx: Schema.Number, dy: Schema.Number, dw: Schema.Number, dh: Schema.Number },
	PressedSaveBox: {},
	SavedBox: {},
	ChangeFailed: {},
});
export type CastMessage = typeof CastMessage.Type;

/**
 * The Cast tab (docs/v2/ux-proposal.md, "Cast"): a card per character with its name, how many
 * panels it is in, its look, and a thumbnail for each of those panels (REQ-472-1, REQ-297-3).
 * A stored crop opens the crop inspector: the panel image with the crop marked, the full-body
 * crop, and Fix crop, Undo crop fix and Not this character (REQ-472-2, REQ-219, REQ-497). A
 * crop never stored is a preview with a dashed border that opens its panel (REQ-472-3).
 */
const CastLayoutSchema = Schema.Literals(['cards', 'one']);

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const CastTabDef = Html.component({
	name: 'CastTab',
	props: Schema.Struct({
		comic: ComicSchema,
		currentId: Schema.NullOr(Schema.String),
		/**
		 * `cards` lists every character, as a phone's Cast tab does; `one` draws only the chosen
		 * one, for the right panel from 48em, where the left panel lists them (#807).
		 */
		layout: CastLayoutSchema,
	}),
	model: CastModel,
	message: CastMessage,
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
});
