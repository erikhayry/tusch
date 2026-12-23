// What can happen in the workspace.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { TextStateSchema } from '#lib/features/comics/contracts/restore-text.ts';
import { DirectionSchema, TextStepSchema } from '#lib/features/comics/client/text-history.ts';
import { PanelTextKindSchema } from '#lib/features/panels/contracts/panel-text.ts';
import { PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { LeftTabSchema } from '../selection';

/** The bottom bar's icon buttons, each named in a tooltip. */
export const BarTipSchema = Schema.Literals(['in', 'out', 'undo', 'redo', 'panels']);
export type BarTip = typeof BarTipSchema.Type;

export const WorkspaceMessage = UiSchema.TaggedEnum({
	ChangedTitle: { text: Schema.String },
	SubmittedTitle: {},
	CancelledTitle: {},
	RenamedComic: { step: TextStepSchema },
	FailedRename: {},
	PickedTab: { tab: LeftTabSchema },
	/** A phone's sheets (#810): the selection's, closed, and the Pages or Cast list. */
	ClosedSheet: {},
	OpenedList: { list: LeftTabSchema },
	ClosedList: {},
	ChangedDraft: { text: Schema.String },
	PressedRedraw: {},
	ShowedLibraryTip: { open: Schema.Boolean },
	ShowedDeleteTip: { open: Schema.Boolean },
	OpenedDetails: {},
	ClosedDetails: {},
	OpenedShare: {},
	ClosedShare: {},
	PickedShare: { value: Schema.String },
	PickedImageFormat: { value: Schema.String },
	PressedDrawLandscapes: {},
	SavedImageFormat: {},
	FailedImageFormat: {},
	AskedDeletePanel: {},
	CancelledDeletePanel: {},
	ConfirmedDeletePanel: {},
	MovedAway: { panelId: Schema.String, focus: Schema.String },
	DeletedPanel: { focus: Schema.String },
	FailedDeletePanel: {},
	PressedDraw: {},
	PressedSketchDraw: { panelId: Schema.String },
	PressedAddPanel: {},
	/** A page's "Add panel to this page", for its first empty place (#890). */
	AskedAddPanelAt: { place: PanelPlaceSchema },
	ToggledSidePanels: {},
	SavedSidePanels: {},
	ChangedWide: { wide: Schema.Boolean },
	ChangedLarge: { large: Schema.Boolean },
	ClosedOver: {},
	/** A second more of the drawing the canvas marks (#804). */
	TickedDrawing: { elapsed: Schema.Number },
	PressedZoomIn: {},
	PressedZoomOut: {},
	PressedZoomFit: {},
	FittedCanvas: { zoom: Schema.Number },
	CameNear: { page: Schema.Number },
	ShowedBarTip: { tip: Schema.NullOr(BarTipSchema) },
	PressedCanvasPanel: { panelId: Schema.String, x: Schema.Number, y: Schema.Number },
	MovedCanvasPointer: { x: Schema.Number, y: Schema.Number },
	EnteredCanvasPlace: { place: PanelPlaceSchema },
	LeftCanvasPlace: { place: PanelPlaceSchema },
	ReleasedCanvasPointer: {},
	CancelledCanvasPointer: {},
	PressedSlot: { place: PanelPlaceSchema },
	OpenedMove: {},
	ClosedMove: {},
	PickedMove: { panelId: Schema.String, value: Schema.String },
	OpenedMoveHere: { place: PanelPlaceSchema },
	ClosedMoveHere: {},
	PickedMoveHere: { place: PanelPlaceSchema, panelId: Schema.String },
	MovedOnCanvas: { panelId: Schema.String },
	SnapFaded: {},
	/** The new image's ink, colour and sound effect are over (#824). */
	Inked: {},
	FailedMoveOnCanvas: {},
	StartedBoxEdit: { panelId: Schema.String, kind: PanelTextKindSchema, index: Schema.Number },
	ChangedBoxEdit: { text: Schema.String },
	CancelledBoxEdit: {},
	SubmittedBoxEdit: {},
	KeptBoxEdit: { step: Schema.NullOr(TextStepSchema) },
	FailedBoxEdit: {},
	/** A change to the text or the title was kept: it is the next to undo (#808). */
	RecordedStep: { step: TextStepSchema },
	/** Undo or Redo, from the bottom bar or its shortcut. */
	PressedStep: { direction: DirectionSchema },
	TookStep: { direction: DirectionSchema, step: TextStepSchema },
	FailedStep: { direction: DirectionSchema, state: TextStateSchema },
	/**
	 * The props changed: a new selection opens its tab, and a change to the pages, the looks or
	 * the image format, from whichever part made it, is a step of Undo (#809).
	 */
	ChangedProps: { tab: Schema.NullOr(LeftTabSchema), steps: Schema.Array(TextStepSchema) },
});

/** What a medium screen shows over the canvas: both side panels, or the right one alone. */
export const OverSchema = Schema.Literals(['both', 'right']);

/** What the workspace tells the App: Draw or Redraw, for the panel image it holds (#795). */
export const WorkspaceEvents = UiSchema.TaggedEnum({
	/** With what the panel's sheet says should change, on a phone; else empty (#810). */
	AskedDraw: { instructions: Schema.String },
	/** Draw all landscapes, in Cover and settings: every one a Pages comic lacks (#898). */
	AskedLandscapes: {},
});
