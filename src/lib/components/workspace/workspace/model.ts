// The workspace's Model and its definition, which its handlers and the parts of its view are written with.
import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { GetSidePanels } from '#lib/features/settings/client/side-panels.ts';
import { SidePanelsSchema } from '#lib/features/settings/contracts/side-panels.ts';
import { TextStateSchema } from '#lib/features/comics/contracts/restore-text.ts';
import {
	DirectionSchema,
	TextHistorySchema,
	TextStepSchema,
} from '#lib/features/comics/client/text-history.ts';
import { PanelTextKindSchema } from '#lib/features/panels/contracts/panel-text.ts';
import { PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { ComicSchema, ImageFormatSchema, ImageVariantSchema } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';
import { LeftTabSchema, SelectionSchema } from '../selection';
import { StoryboardAddSchema, StoryboardFocusSchema } from '../storyboard/model';
import { InkingSchema } from '../inking';
import { BarTipSchema, OverSchema, WorkspaceEvents, WorkspaceMessage } from './messages';

/** What the image format's status line says after a pick. */
export const FormatStatusSchema = Schema.Literals(['saved', 'notSaved']);

/** Why the title field is marked: nothing typed, or the write failed. */
const TitleErrorSchema = Schema.Literals(['empty', 'notSaved']);

export const WorkspaceModel = Schema.Struct({
	/** The title as typed in Cover and settings, until it is saved or put back (#806). */
	draftTitle: Schema.NullOr(Schema.String),
	renaming: Schema.Boolean,
	titleError: Schema.NullOr(TitleErrorSchema),
	/** The left panel's tab picked here; a new selection opens its own (see `tabFor`). */
	tab: LeftTabSchema,
	/** On a phone (#810): the selected panel's or page's sheet is open. */
	sheet: Schema.Boolean,
	/** On a phone, the Pages or the Cast list, open as a sheet over the comic. */
	list: Schema.NullOr(LeftTabSchema),
	/** What the panel's sheet says should change, for the Redraw box it opens. */
	draft: Schema.String,
	/** The Comic details sheet is open (docs/v2/ux-proposal.md, "Comic details"). */
	details: Schema.Boolean,
	/** The Share and export menu is open. */
	shareOpen: Schema.Boolean,
	/** The format picked, shown at once while its write and the refetch run. */
	pickedFormat: Schema.NullOr(ImageFormatSchema),
	formatStatus: Schema.NullOr(FormatStatusSchema),
	/** "Delete panel" asks first, for this panel (REQ-323-5). */
	deleting: Schema.NullOr(Schema.String),
	deleteFailed: Schema.Boolean,
	/** The storyboard thumbnail to focus once a panel is gone (REQ-225-4). */
	focus: Schema.NullOr(StoryboardFocusSchema),
	/** The Library button's name shows in a tooltip (#794). */
	libraryTip: Schema.Boolean,
	/** "Delete panel", an icon beside the panel's heading, has its name in a tooltip (#801). */
	deleteTip: Schema.Boolean,
	/** The side panels as last toggled here, before the stored choice is read back (#795). */
	sidePanels: Schema.NullOr(SidePanelsSchema),
	/** The bottom bar's "Add panel", for the storyboard to open its popup (#795). */
	add: Schema.NullOr(StoryboardAddSchema),
	/** The panel whose sketch's "Draw" was pressed before it was selected (#830). */
	drawNext: Schema.NullOr(Schema.String),
	/** Wide enough for the canvas, with the stage's head in the right panel (#796). */
	wide: Schema.Boolean,
	/** From about 80em, where the side panels sit beside the canvas (#811). */
	large: Schema.Boolean,
	/** The side panels open over the canvas on a medium screen, if any (#811). */
	over: Schema.NullOr(OverSchema),
	/** The breakpoint has answered: a phone's sheets wait for it, so none opens on a wide screen. */
	measured: Schema.Boolean,
	/** The canvas's zoom, in percent, and how many times it was fitted to the window (#797). */
	zoom: Schema.Number,
	fit: Schema.Number,
	/** The canvas's pages that came near its view, whose pictures it draws (REQ-039). */
	near: Schema.Array(Schema.Number),
	/** Which zoom button's name shows in its tooltip. */
	barTip: Schema.NullOr(BarTipSchema),
	/** How long the panel being drawn has been, in whole seconds, as its mark on the canvas shows. */
	drawingElapsed: Schema.Number,
	/**
	 * A press on a panel on the canvas, a drag once it has moved, and where it would drop: a
	 * slot, or "Not in comic" when `slot` is null (#799).
	 */
	drag: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			x: Schema.Number,
			y: Schema.Number,
			moved: Schema.Boolean,
			over: Schema.NullOr(PanelPlaceSchema),
		}),
	),
	/** The selected panel's "Move to…" menu, in the right panel, is open. */
	moveOpen: Schema.Boolean,
	/** The canvas's empty slot whose "Move a panel here" menu is open. */
	moveHere: Schema.NullOr(PanelPlaceSchema),
	/**
	 * The canvas's selected empty slot, which "Add panel" fills (#805), kept with the selection it
	 * was picked under: choosing anything else leaves it unselected.
	 */
	slot: Schema.NullOr(Schema.Struct({ place: PanelPlaceSchema, under: Schema.String })),
	/** A move on the canvas is being written, so another waits (REQ-032). */
	moving: Schema.Boolean,
	moveFailed: Schema.Boolean,
	/** The panel a drop is being written for: it waits out of sight, not back at its old place (#829). */
	landing: Schema.NullOr(Schema.String),
	/** The panel that has just landed in a new place, which says so for a moment (#829). */
	snapped: Schema.NullOr(Schema.String),
	/** The panel being drawn, and the one whose new image is being inked and coloured (#824). */
	inking: InkingSchema,
	/** A box of the selected panel being edited in place on the canvas (#800). */
	boxEdit: Schema.NullOr(
		Schema.Struct({
			panelId: Schema.String,
			kind: PanelTextKindSchema,
			index: Schema.Number,
			text: Schema.String,
			empty: Schema.Boolean,
		}),
	),
	boxSaving: Schema.Boolean,
	boxFailed: Schema.Boolean,
	/** Undo and Redo of the text and the title, until the comic is closed (#808). */
	history: TextHistorySchema,
	/**
	 * How many times Undo or Redo put the looks back: the looks form is keyed by it, so it drops
	 * what was picked there and shows the looks as they are (#809).
	 */
	looksRestored: Schema.Number,
	/** The data Undo or Redo is writing, so the change it makes isn't recorded as a new step. */
	expecting: Schema.Array(TextStateSchema),
	/** The last step taken, for the screen reader to hear once. */
	said: Schema.NullOr(Schema.Struct({ direction: DirectionSchema, step: TextStepSchema })),
});

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const WorkspaceDef = Html.component({
	name: 'Workspace',
	props: Schema.Struct({
		title: Schema.String,
		comic: ComicSchema,
		selection: SelectionSchema,
		/** It was just imported from a file of a comic the library had: it is a copy (REQ-493-2). */
		importedCopy: Schema.Boolean,
		/** The page tools' Delete page, for the storyboard to finish (#721, #798). */
		deletePage: Schema.NullOr(Schema.Number),
		/** The panel whose image is being drawn, marked in the storyboard (REQ-301-4). */
		drawing: Schema.NullOr(Schema.String),
		/** The variant tab the panel image shows: Draw or Redraw of the bottom bar follows it (#1059). */
		imageTab: ImageVariantSchema,
		/** Changes made to the comic just before it opened, for Undo: the story check's fixes (#886). */
		undoable: Schema.optional(Schema.Array(TextStepSchema)),
		/** A page's address names this page: the canvas opens there (#796). */
		revealPage: Schema.optional(Schema.NullOr(Schema.Number)),
	}),
	model: WorkspaceModel,
	message: WorkspaceMessage,
	events: WorkspaceEvents,
	queries: { sidePanels: { query: GetSidePanels, args: () => ({}) } },
	// The stage's panel image, which the App holds and places here, so a request runs on in
	// page mode too (#738, REQ-301-4).
	slots: ['panelImage'],
	// Read only so a language switch redraws it in the new language (REQ-444-2).
	reads: { preferences: PreferencesNoDeps },
});
