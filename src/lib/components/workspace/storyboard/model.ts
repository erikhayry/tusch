// The Pages list's Model, Messages and definition.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { GetFoldedPages } from '#lib/features/settings/client/folded-pages.ts';
import { ComicSchema } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';
import { SelectionSchema } from '../selection';

/** Asks the storyboard to focus a thumbnail; `seq` makes each ask new (REQ-225-4). */
export const StoryboardFocusSchema = Schema.Struct({ target: Schema.String, seq: Schema.Number });

/**
 * The bottom bar's "Add panel": open the add popup at `index`, once per `seq` (#795). From an
 * empty slot on the canvas, `place` is that slot, which the new panel fills (#799).
 */
export const StoryboardAddSchema = Schema.Struct({
	index: Schema.Number,
	seq: Schema.Number,
	place: Schema.optional(PanelPlaceSchema),
});

/** A new panel being written at `index`: running, or failed with why. */
const RequestSchema = Schema.Struct({
	index: Schema.Number,
	place: Schema.optional(PanelPlaceSchema),
	instruction: Schema.String,
	failure: Schema.NullOr(
		Schema.Struct({ reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) }),
	),
});

export const StoryboardModel = Schema.Struct({
	/**
	 * The add-panel popup, open for the place a panel goes, with what is typed: an instruction
	 * for the AI, or in a written comic the scene, which can't be empty (REQ-524-3).
	 */
	adding: Schema.NullOr(
		Schema.Struct({
			index: Schema.Number,
			place: Schema.optional(PanelPlaceSchema),
			instruction: Schema.String,
			empty: Schema.Boolean,
		}),
	),
	request: Schema.NullOr(RequestSchema),
	/** Counts requests, so each card starts its clock at 0:00. */
	runs: Schema.Number,
	/** The page the page tools' Delete page is deleting, for focus to go to Add page after. */
	deletingPage: Schema.NullOr(Schema.Number),
	/** The pages folded shut since the list opened; until one is, what this browser kept (#892). */
	folded: Schema.NullOr(Schema.Array(Schema.Int)),
	/** A page change is being written, so another waits (REQ-032). */
	pagesBusy: Schema.Boolean,
	/** The last page change wasn't saved. */
	pagesFailed: Schema.Boolean,
	/** The window is wide enough to drag in: the 48em breakpoint (REQ-713-7). */
	wide: Schema.Boolean,
	/** A press on a thumbnail, which is a drag once the pointer has moved (REQ-713). */
	drag: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			x: Schema.Number,
			y: Schema.Number,
			moved: Schema.Boolean,
			/** The slot or tray the pointer is over, where a drop would put the panel. */
			over: Schema.NullOr(PanelPlaceSchema),
		}),
	),
});
export type StoryboardModel = typeof StoryboardModel.Type;

export const StoryboardMessage = UiSchema.TaggedEnum({
	OpenedAdd: { index: Schema.Number, place: Schema.optional(PanelPlaceSchema) },
	ClosedAdd: {},
	ChangedInstruction: { text: Schema.String },
	SubmittedAdd: {},
	Added: { panelId: Schema.String },
	FailedWritten: {},
	Failed: { reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) },
	Cancelled: {},
	TriedAgain: {},
	ClosedFailure: {},
	AskedFocus: { target: Schema.String },
	ToggledPage: { page: Schema.Int },
	ChoseCover: {},
	SavedFolded: {},
	Moved: { panelId: Schema.String },
	PressedAddPage: {},
	ChangedPages: {},
	FailedPages: {},
	ArrivedToDelete: { page: Schema.Number },
	ChangedWide: { wide: Schema.Boolean },
	PressedThumb: { panelId: Schema.String, x: Schema.Number, y: Schema.Number },
	MovedPointer: { x: Schema.Number, y: Schema.Number },
	EnteredPlace: { place: PanelPlaceSchema },
	LeftPlace: { place: PanelPlaceSchema },
	ReleasedPointer: {},
	CancelledPointer: {},
});
export type StoryboardMessage = typeof StoryboardMessage.Type;

export const StoryboardEvents = UiSchema.TaggedEnum({
	/** Its "Cover and settings" row was chosen: on a phone, they open in a sheet (#892). */
	ChoseCover: {},
});

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const StoryboardDef = Html.component({
	name: 'Storyboard',
	props: Schema.Struct({
		comic: ComicSchema,
		selection: SelectionSchema,
		/** The panel whose image is being drawn, marked here (REQ-301-4). */
		drawing: Schema.NullOr(Schema.String),
		focus: Schema.NullOr(StoryboardFocusSchema),
		add: Schema.NullOr(StoryboardAddSchema),
		/** A page the page tools asked to delete, counted from 1 (#721, #798). */
		deletePage: Schema.NullOr(Schema.Number),
	}),
	model: StoryboardModel,
	message: StoryboardMessage,
	events: StoryboardEvents,
	queries: {
		folded: { query: GetFoldedPages, args: ({ props }) => ({ comicId: props.comic.id }) },
	},
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
});
