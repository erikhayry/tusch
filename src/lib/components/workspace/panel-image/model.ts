// What the panel image component is made of: its Model, Messages and events, and the definition the
// other files' handlers and views are typed against.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { PanelCheckSchema } from '#lib/features/panels/contracts/panel-review.ts';
import {
	PanelQuestionSchema,
	PanelQuestionsResultSchema,
} from '#lib/features/panels/contracts/panel-questions.ts';
import { GetAiLoop } from '#lib/features/settings/client/ai-loop.ts';
import { UploadFailureReasonSchema } from '#lib/features/panels/client/upload-panel-image.ts';
import { ComicSchema, ImageVariantSchema } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';

/** What the user asks for in the Generate drawer. */
const DraftFields = {
	instructions: Schema.String,
	useCurrentImage: Schema.Boolean,
	/** Photos attached for this request only, as data URLs, at most PANEL_PHOTO_MAX. */
	photos: Schema.Array(Schema.String),
	/** The crop chosen for each character's reference; a character left off has none (REQ-100-2). */
	references: Schema.Array(Schema.Struct({ characterId: Schema.String, imageId: Schema.String })),
};

/** The file types Upload and "Attach a photo" take (REQ-584-7, REQ-354-7). */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/**
 * What a check is of (#882): a whole image, the portrait a comic in both formats draws alone,
 * or the landscape drawn from that portrait once it is approved.
 */
const ReviewPartSchema = Schema.Literals(['image', 'portrait', 'landscape']);
export type ReviewPart = typeof ReviewPartSchema.Type;

/**
 * Where the box is on its way to a drawing (#880): the brief, the AI reading it, or the
 * questions it asks, each with the answer picked. The first answer is its recommendation.
 * After a drawing it comes back as the AI's check of the new image (#881).
 */
const StepSchema = Schema.TaggedUnion({
	Brief: {},
	/** `framing`: it reads the approved portrait, for the one question before its landscape (#882). */
	Reading: { framing: Schema.Boolean },
	Questions: {
		plan: Schema.String,
		questions: Schema.Array(PanelQuestionSchema),
		picks: Schema.Array(Schema.Number),
		framing: Schema.Boolean,
	},
	Review: { checks: Schema.Array(PanelCheckSchema), part: ReviewPartSchema },
});
export type Step = typeof StepSchema.Type;
export const BRIEF: Step = { _tag: 'Brief' };

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

/** The comic's panel image request: running, or why it failed, with what was asked. */
const RequestSchema = Schema.Struct({
	panelId: Schema.String,
	...DraftFields,
	/** Set when the request makes only the variant the image lacks. */
	variant: Schema.NullOr(ImageVariantSchema),
	/** Set when it replaces an image, which can then be restored. */
	replaces: Schema.Boolean,
	failure: Schema.NullOr(FailureSchema),
	/** The scene as the answers to the AI's questions left it, kept as the drawing starts (#880). */
	scene: Schema.optionalKey(Schema.String),
	/** A comic in both formats draws the portrait alone; its landscape waits for approval (#882). */
	portraitOnly: Schema.optionalKey(Schema.Boolean),
	/** What the portrait was asked with, for the check of the landscape drawn from it (#882). */
	brief: Schema.optionalKey(Schema.String),
});
export type Request = typeof RequestSchema.Type;

/** The AI's check of a panel's new image, with the references the image was drawn with (#881). */
export const ReviewFields = {
	panelId: Schema.String,
	references: DraftFields.references,
	checks: Schema.Array(PanelCheckSchema),
	/** What the image, or the portrait a landscape came from, was asked with (#882). */
	instructions: Schema.String,
	part: ReviewPartSchema,
};

export const PanelImageMessage = UiSchema.TaggedEnum({
	AskedFocusControls: {},
	ChangedWide: { wide: Schema.Boolean },
	ToggledDrawer: {},
	ClosedDrawer: {},
	ChangedInstructions: { text: Schema.String },
	ToggledCurrentImage: {},
	Submitted: {},
	/** The AI read the brief (#880): its plan and what it asks, or nothing to ask. */
	GotQuestions: PanelQuestionsResultSchema.fields,
	BoxClosed: {},
	PickedAnswer: { question: Schema.Number, answer: Schema.Number },
	SkippedQuestions: {},
	WentBackToBrief: {},
	/** The AI looked at the image a drawing made (#881); no checks is nothing to report. */
	GotReview: ReviewFields,
	/** The check opens; `still` says focus is where the drawing left it, so the check takes it. */
	SettledReview: { ...ReviewFields, still: Schema.Boolean },
	/** A press outside the box or the check: it goes, and focus stays where the press put it. */
	PressedOutside: {},
	PressedFix: {},
	PressedApprove: {},
	Approved: {},
	FailedApprove: { panelId: Schema.String },
	PressedRedrawInstead: {},
	/** Approve all, in the status bar: every portrait that waits gets its landscape (#882). */
	PressedApproveAll: {},
	DismissedWaiting: {},
	/** Draw my picture, in a kids comic: drawn from the child's words alone (#755). */
	RequestedDrawing: {},
	/** Talk to the AI, in a kids comic (#757): what the child types, a tip, Redraw my picture. */
	ChangedTalk: { text: Schema.String },
	PickedTip: { starter: Schema.String },
	RequestedRedraw: {},
	/** Keep the new one, after a kids redraw; Go back to the last one is PressedRestore. */
	PressedKeep: { panelId: Schema.String },
	Kept: {},
	FailedKeep: {},
	PickedPhoto: { files: Schema.Array(Schema.instanceOf(File)) },
	RejectedPhoto: {},
	PreparedPhotos: { dataUrls: Schema.Array(Schema.String) },
	FailedPhoto: {},
	RemovedPhoto: { index: Schema.Number },
	OpenedReferences: { characterId: Schema.String },
	ClosedReferences: {},
	/** `imageId` is a crop's id, or `NO_REFERENCE` to turn the chip off. */
	PickedReference: { characterId: Schema.String, imageId: Schema.String },
	PickedUpload: { file: Schema.instanceOf(File) },
	RejectedUpload: {},
	Uploaded: { variant: ImageVariantSchema },
	FailedUpload: { reason: UploadFailureReasonSchema },
	PickedVariant: { variant: ImageVariantSchema },
	CreatedVariant: { variant: ImageVariantSchema },
	/** Draw all landscapes, from Cover and settings (#898). */
	AskedLandscapes: {},
	Drew: { failedVariant: Schema.NullOr(ImageVariantSchema) },
	/** A drawing ended; `still` says focus is where the drawing left it (#804). */
	SettledDrawing: { panelId: Schema.String, still: Schema.Boolean },
	Failed: FailureSchema.fields,
	Cancelled: {},
	TriedAgain: {},
	ClosedFailure: {},
	AskedRemove: { variant: Schema.NullOr(ImageVariantSchema) },
	CancelledRemove: {},
	ConfirmedRemove: {},
	Removed: {},
	FailedRemove: {},
	PressedRestore: { panelId: Schema.String },
	Restored: {},
	FailedRestore: {},
	DismissedOffer: {},
});

export type PanelImageMessage = typeof PanelImageMessage.Type;

/** Which panel is being drawn, for the storyboard (REQ-301-4); `null` once none is. */
export const PanelImageEvents = UiSchema.TaggedEnum({
	Drawing: { panelId: Schema.NullOr(Schema.String) },
	/** The variant tab changed, so the bottom bar's Draw or Redraw follows it (#1059). */
	ShowedTab: { tab: ImageVariantSchema },
});

export const PanelImageModel = Schema.Struct({
	/** The drawer, open for one panel, with what is typed in it and how its photo is doing. */
	drawer: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			/** The id of the button that opened it, which gets focus back (#802). */
			opener: Schema.String,
			/** Whether it takes focus as it opens; not when it comes back after a failure. */
			takeFocus: Schema.Boolean,
			...DraftFields,
			photoState: Schema.Literals(['none', 'preparing', 'refused']),
			/** The character whose reference menu is open. */
			referenceMenu: Schema.NullOr(Schema.String),
			step: StepSchema,
		}),
	),
	/** An upload running on a panel, and the last one that failed and why. */
	uploading: Schema.NullOr(Schema.Struct({ panelId: Schema.String, replaces: Schema.Boolean })),
	uploadError: Schema.NullOr(
		Schema.Struct({ panelId: Schema.String, reason: UploadFailureReasonSchema }),
	),
	request: Schema.NullOr(RequestSchema),
	/** How many requests have started: the activity card's key, so each starts at 0:00. */
	runs: Schema.Number,
	/** The variant tab picked, when the format asks for both (REQ-103-4). */
	tab: ImageVariantSchema,
	/** The variant the last request couldn't make, on its panel, until the next one (REQ-103-3). */
	partial: Schema.NullOr(Schema.Struct({ panelId: Schema.String, variant: ImageVariantSchema })),
	/** The variant, or with `null` the whole image, a removal asks about, then removes. */
	removing: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			variant: Schema.NullOr(ImageVariantSchema),
			confirmed: Schema.Boolean,
		}),
	),
	/** The panel whose previous image is on its way back. */
	restoring: Schema.NullOr(Schema.String),
	/** The panel the toast offers to restore, while it shows. */
	offered: Schema.NullOr(Schema.String),
	/** The last removal or restore that failed; it says so until the next one. */
	changeFailed: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			change: Schema.Literals(['version', 'image', 'restore', 'keep', 'approve']),
		}),
	),
	/** What a child is typing to the AI, and last asked, by panel (#757); never stored. */
	talk: Schema.Record(Schema.String, Schema.String),
	asked: Schema.Record(Schema.String, Schema.String),
	/** The kids panel whose new picture is being kept. */
	keeping: Schema.NullOr(Schema.String),
	/** From 48em the box opens beside the panel's page on the canvas; below, it is a sheet. */
	wide: Schema.Boolean,
	/** The panel whose new image came while focus was elsewhere, as a screen reader hears it. */
	ready: Schema.NullOr(Schema.Number),
	/** The panel whose check came while focus was elsewhere, said the same way (#881). */
	checked: Schema.NullOr(Schema.Number),
	/**
	 * Draw all landscapes (#898): the panels still to draw after the one drawing, and how many
	 * there were, for the status bar's "2 of 5". `null` when no such run is going.
	 */
	landscapes: Schema.NullOr(
		Schema.Struct({ next: Schema.Array(Schema.String), total: Schema.Number }),
	),
	/** The panels whose portrait was drawn alone here and isn't approved yet (#882). */
	waiting: Schema.Array(Schema.String),
});

/**
 * A panel's image on the stage, with Generate and its drawer (docs/v2/ux-proposal.md, "Panel
 * stage" and "Generate drawer"). The request belongs to the comic: the workspace keeps this
 * one instance while the user moves between panels, the cover and the cast, so it runs on,
 * and leaving the comic ends it (REQ-301-4). While it runs, the activity card stands in for
 * that panel's image, and no other panel can start one (REQ-468-4).
 */
export type Drawer = NonNullable<typeof PanelImageModel.Type.drawer>;

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const PanelImageDef = Html.component({
	name: 'PanelImage',
	props: Schema.Struct({
		comic: ComicSchema,
		panelId: Schema.NullOr(Schema.String),
		/** Counts the editor's Draw and Redraw presses: each one opens the Redraw box (#802). */
		focusControls: Schema.optional(Schema.Number),
		/** What a phone's panel sheet said should change, which the box it opens starts with (#810). */
		drawText: Schema.optional(Schema.String),
		/** Counts Draw all landscapes presses in Cover and settings (#898). */
		drawLandscapes: Schema.optional(Schema.Number),
	}),
	model: PanelImageModel,
	message: PanelImageMessage,
	events: PanelImageEvents,
	// "Ask before drawing", from Settings (#880).
	queries: { loop: { query: GetAiLoop, args: () => ({}) } },
	// Read only so a language switch redraws it in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
});
