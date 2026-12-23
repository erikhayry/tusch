import { Effect, Layer, Schema, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Head, Router, Subscription, UiSchema } from 'effect/ui';
import { formatElapsed } from '../activity-card/activity-card';
import { Html, HtmlCommand, HtmlSubscription } from 'effect/ui/html';
import { Button, Drawer, makeTabs, Toolbar, Tooltip } from 'effect/ui/kit';
import {
	File as PagesIcon,
	LibraryBig,
	Minus,
	PanelLeftClose,
	PanelLeftOpen,
	Plus,
	Redo2,
	Settings as SettingsIcon,
	Trash2,
	Undo2,
	Users,
	X,
} from 'lucide';
import {
	GetSidePanels,
	SidePanelsLive,
	SaveSidePanels,
} from '#lib/features/settings/client/side-panels.ts';
import { type SidePanels, SidePanelsSchema } from '#lib/features/settings/contracts/side-panels.ts';
import { BoxLooksForm } from '../comic-details/box-looks-form';
import { ComicFacts } from '../comic-details/comic-facts';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { RenameComic } from '#lib/features/comics/client/rename-comic.ts';
import { RestoreText } from '#lib/features/comics/client/restore-text.ts';
import { type TextState, TextStateSchema } from '#lib/features/comics/contracts/restore-text.ts';
import {
	type Direction,
	DirectionSchema,
	comicSteps,
	EMPTY_HISTORY,
	liveHistory,
	nextStep,
	panelTextStep,
	recorded,
	sameState,
	stepsInPlace,
	TextHistorySchema,
	type TextStep,
	TextStepSchema,
	titleStep,
} from '#lib/features/comics/client/text-history.ts';
import { SetImageFormat } from '#lib/features/comics/client/set-image-format.ts';
import { DeletePanel } from '#lib/features/panels/client/delete-panel.ts';
import { ComicTitleSchema } from '#lib/features/comics/contracts/rename-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { indexAt } from '#lib/features/comics/client/comic-pages.ts';
import { MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import {
	type PanelTextKind,
	PanelTextKindSchema,
	PanelTextSchema,
} from '#lib/features/panels/contracts/panel-text.ts';
import {
	type PanelMove,
	type PanelPlace,
	PanelPlaceSchema,
} from '#lib/features/pages/contracts/pages.ts';
import {
	type Comic,
	ComicSchema,
	type ComicMode,
	ComicModeSchema,
	ImageFormatSchema,
	isPanelsComic,
	modeOf,
	type Panel,
} from '#lib/types/comic.ts';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { FooterHeight, HeaderHeight } from '../header/header-height';
import { icon } from '../icon/icon';
import { DownloadComic } from '../reader/download-comic';
import { shareActionOf, shareMenu } from '../share-menu/share-menu';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ChoiceGroup } from '../settings/choice-group';
import { CastTab } from './cast-tab';
import { castPeek, castRows } from './cast-rows';
import { moveFrom, moveMenu, moveOf } from './move-menu';
import { PageTools } from './page-tools';
import { PanelText } from './panel-text';
import {
	briefLabel,
	hrefOf,
	type LeftTab,
	LeftTabSchema,
	panelPlace,
	SelectionSchema,
	selectionKey,
	type Selection,
	tabFor,
	ADD_BUTTON_ID,
	DRAW_BUTTON_ID,
} from './selection';
import { Storyboard, StoryboardAddSchema, StoryboardFocusSchema } from './storyboard';
import { AddCharacterForm } from './add-character';
import { CanvasBoxField, canvasBoxRef, canvasPageRef, canvasPanelRef, canvasView } from './canvas';
import { inkingAfter, inkingFrom, type Inking, InkingSchema } from './inking';
import { panelsNeedingImage, panelsNeedingLandscape } from './needs-image';
import overlayStyles from './overlay.module.css';
import styles from './workspace.module.css';
import kit from '../kit/controls.module.css';

/** The two modes, as the composer offers them, each with a line on what it means (#898). */
const COMIC_MODES: ReadonlyArray<{ value: ComicMode; label: () => string; hint: () => string }> = [
	{ value: 'portrait', label: m.comicModePanels, hint: m.comicModePanelsHint },
	{ value: 'both', label: m.comicModePages, hint: m.comicModePagesHint },
];

// The left panel's tabs on a wide screen (#794): the pages and panels, or the cast.
const LeftTabs = makeTabs({ value: LeftTabSchema });
const LEFT_TABS: ReadonlyArray<LeftTab> = ['pages', 'cast'];

/** A list's name: a Panels comic's first one lists its panels, not pages (#896). */
const listName = (comic: Comic, list: LeftTab) =>
	list === 'cast' ? m.inspectorCast() : isPanelsComic(comic) ? m.panelsTab() : m.pagesTab();

const Navigation = Router.navigable(AppRoute);

const DeletePanelButton = Html.ref('Workspace.deletePanel', 'button');
// The phone's bottom bar's Pages and Cast, which get focus back as their list closes (#810).
const ListButton = {
	pages: Html.ref('Workspace.pagesList', 'button'),
	cast: Html.ref('Workspace.castList', 'button'),
} as const;
/** The More menu's own item beside the ways out, on a phone (#810). */
const MORE_SETTINGS = 'settings';

/** The workspace's Export menu: the file to read and the backup. */
const SHARE_ACTIONS = ['file', 'backup'] as const;

/** The bottom bar's icon buttons, each named in a tooltip. */
const BarTipSchema = Schema.Literals(['in', 'out', 'undo', 'redo', 'panels']);
type BarTip = typeof BarTipSchema.Type;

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

/**
 * Ctrl or Cmd + Z undoes, with Shift it redoes (#808). Shift turns "z" into "Z" on most keyboards,
 * so Redo matches both; the Undo row says no Shift, or it would match Redo's press too.
 */
const UNDO_SHORTCUTS = [
	{
		key: 'z',
		mod: true,
		shift: true,
		message: WorkspaceMessage.PressedStep({ direction: 'redo' }),
	},
	{
		key: 'Z',
		mod: true,
		shift: true,
		message: WorkspaceMessage.PressedStep({ direction: 'redo' }),
	},
	{
		key: 'z',
		mod: true,
		shift: false,
		message: WorkspaceMessage.PressedStep({ direction: 'undo' }),
	},
] as const;

const CLOSE_OVER = { key: 'Escape', message: WorkspaceMessage.ClosedOver() } as const;

/** `states` without one that holds the same data as `state`. */
const withoutState = (states: ReadonlyArray<TextState>, state: TextState) => {
	const at = states.findIndex((each) => sameState(each, state));
	return at < 0 ? states : states.toSpliced(at, 1);
};

/** The history once a step that couldn't be taken is dropped from where it was put. */
const withoutLast = (history: typeof TextHistorySchema.Type, direction: Direction) =>
	direction === 'undo'
		? { ...history, redo: history.redo.slice(0, -1) }
		: { ...history, undo: history.undo.slice(0, -1) };

/** What a step changed, in words: "caption of panel 1" (#808). */
const changeWords = (comic: Comic, { kind, before, number: at }: TextStep) => {
	switch (before._tag) {
		case 'Title':
			return m.changeTitle();
		case 'Looks':
			return m.changeLooks();
		case 'ImageFormat':
			return m.changeImageFormat();
		case 'Pages':
			if (kind === 'layout') {
				return m.changeLayout({ number: at ?? 1 });
			}
			return kind === 'takeOut' ? m.changeTakeOut() : m.changeMove({ number: at ?? 1 });
	}
	const number =
		panelPlace(comic, before.panelId)?.number ??
		comic.panels.findIndex(({ id }) => id === before.panelId) + 1;
	switch (kind) {
		case 'caption':
			return m.changeCaption({ number });
		case 'line':
			return m.changeLine({ number });
		default:
			return m.changeScene({ number });
	}
};

/** How far a press on a canvas panel travels before it is a drag, as in the storyboard. */
const DRAG_THRESHOLD = 6;

/** How long a landed panel says "SNAP!" (#829): as long as its mark takes to fade. */
const SNAP_SHOWN = '700 millis';
/** Twice `--duration-ink`, then the sound effect's `--duration-snap`. */
const INK_SHOWN = '2300 millis';

/** Changes to the pages are redrawn before focus moves to the moved panel. */
const REDRAWN = '10 seconds';

/** The bottom bar's zoom (#797): steps of 25 %, from 25 % to 200 %. A fit may go smaller. */
const ZOOM = { step: 25, min: 25, max: 200, fitMin: 10 } as const;

/** The next step from `zoom`, in or out, on the 25 % grid, within the bounds. */
export const zoomStep = (zoom: number, direction: 1 | -1) => {
	const next =
		direction === 1
			? Math.floor(zoom / ZOOM.step) * ZOOM.step + ZOOM.step
			: Math.ceil(zoom / ZOOM.step) * ZOOM.step - ZOOM.step;
	return Math.min(ZOOM.max, Math.max(ZOOM.min, next));
};

const samePlace = (a: PanelPlace, b: PanelPlace) => a.page === b.page && a.slot === b.slot;

/**
 * Where a drop on `place` puts the panel: the slot, or for "Not in comic" its own page's tray
 * (#798). None for the place it is already in.
 */

const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);

/**
 * What a new selection opens on a phone (#810). A panel opens its sheet; so does a page, or the
 * cover its Cover and settings, unless chosen from the Pages list, which then closes. A
 * character shows in the Cast list.
 */
const phoneSheets = (
	model: { readonly list: LeftTab | null; readonly wide: boolean },
	selection: Selection,
) => {
	const fromList = model.list !== null;
	return {
		sheet: selection._tag === 'Panel' || (selection._tag === 'Page' && !fromList),
		list: () => (selection._tag === 'Character' ? ('cast' as const) : null),
		details: (open: boolean) => open || (!model.wide && !fromList && selection._tag === 'Cover'),
		draft: () => '',
	};
};

const focusBox = (edit: { panelId: string; kind: PanelTextKind; index: number }) =>
	HtmlCommand.focus(canvasBoxRef(edit.panelId, edit.kind, edit.index), () => Component.noop);

/** Moves a panel from the canvas, one write, then focus follows it there (#799). */
const moveOnCanvas = (comicId: string, panelId: string, move: PanelMove) =>
	MovePanel.make({ comicId, panelId, move }).pipe(
		Command.match({
			onSuccess: () => WorkspaceMessage.MovedOnCanvas({ panelId }),
			onFailure: () => WorkspaceMessage.FailedMoveOnCanvas(),
		}),
		Command.afterRefetch(REDRAWN),
	);

/** From the breakpoint the canvas moves and zooms, with side panels; a phone stacks it (#810). */
const WIDE = '(min-width: 48em)';

/**
 * From about 80em the side panels sit beside the canvas, as stored (#795). Between a phone and
 * that they start hidden and open over the canvas, which keeps its room (#811).
 */
const LARGE = '(min-width: 80em)';

/** What a medium screen shows over the canvas: both side panels, or the right one alone. */
const OverSchema = Schema.Literals(['both', 'right']);

/** The left panel, which takes focus as the side panels open over the canvas (#811). */
const LeftPanel = Html.ref('Workspace.leftPanel', 'div');
/** The bottom bar's side panels toggle, which focus goes back to as they close. */
const PanelsToggle = Html.ref('Workspace.panelsToggle', 'button');

/** What the workspace tells the App: Draw or Redraw, for the panel image it holds (#795). */
export const WorkspaceEvents = UiSchema.TaggedEnum({
	/** With what the panel's sheet says should change, on a phone; else empty (#810). */
	AskedDraw: { instructions: Schema.String },
	/** Draw all landscapes, in Cover and settings: every one a Pages comic lacks (#898). */
	AskedLandscapes: {},
});

/** What the image format's status line says after a pick. */
const FormatStatusSchema = Schema.Literals(['saved', 'notSaved']);

/** Why the title field is marked: nothing typed, or the write failed. */
const TitleErrorSchema = Schema.Literals(['empty', 'notSaved']);

const WorkspaceModel = Schema.Struct({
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

/** Between a phone and about 80em, where the side panels open over the canvas (#811). */
const isMedium = (model: { readonly wide: boolean; readonly large: boolean }) =>
	model.wide && !model.large;

/** The side panels shown: as toggled here, else as stored, else shown. */
const sidePanelsOf = (
	toggled: SidePanels | null,
	stored: AsyncResult.AsyncResult<SidePanels, unknown>,
): SidePanels => toggled ?? (AsyncResult.isSuccess(stored) ? stored.value : 'shown');

/**
 * The bottom bar's items: the panel's or the cover's Draw or Redraw (#803), Add panel, which is
 * always there (#805), Undo, Redo and the zoom. The side panels' toggle is in the left panel
 * (#900), and last here while they are hidden, since nothing of them then shows (#979).
 */
const toolbarItems = (
	drawn: 'panel' | 'cover' | null,
	wide: boolean,
	can: { readonly undo: boolean; readonly redo: boolean },
	panelsHidden: boolean,
) =>
	wide ? [...wideItems(drawn, can), ...(panelsHidden ? [{ value: 'panels' }] : [])] : PHONE_ITEMS;

/**
 * A phone's bar (#810): Pages, Cast and Add panel, which fit 320 px. Draw or Redraw is first in
 * the panel's or the cover's sheet.
 */
const PHONE_ITEMS = [{ value: 'pages' }, { value: 'cast' }, { value: 'add' }];

const wideItems = (
	drawn: 'panel' | 'cover' | null,
	can: { readonly undo: boolean; readonly redo: boolean },
) => [
	...(drawn === null ? [] : [{ value: 'draw' }]),
	{ value: 'add' },
	// Undo and Redo stay focusable when there is nothing to take, so focus isn't lost (#808).
	{ value: 'undo', disabled: !can.undo, focusableWhenDisabled: true },
	{ value: 'redo', disabled: !can.redo, focusableWhenDisabled: true },
	{ value: 'zoomOut' },
	{ value: 'zoomFit' },
	{ value: 'zoomIn' },
];

/**
 * Opens the storyboard's add box for `target`. The Pages list holds the request's card, so it is
 * the tab shown; on a phone the list opens, with the box in it (#810).
 */
const openAddBox = (
	model: { readonly wide: boolean },
	target: { readonly index: number; readonly place?: typeof PanelPlaceSchema.Type },
) => ({
	tab: 'pages' as const,
	list: (list: (typeof WorkspaceModel.Type)['list']) => (model.wide ? list : ('pages' as const)),
	add: (previous: (typeof WorkspaceModel.Type)['add']) => ({
		...target,
		seq: (previous?.seq ?? 0) + 1,
	}),
});

/** The selected empty slot, while the selection it was picked under is still the one. */
const selectedSlot = (
	model: { readonly slot: (typeof WorkspaceModel.Type)['slot'] },
	selection: Selection,
) =>
	model.slot !== null && model.slot.under === selectionKey(selection) ? model.slot.place : null;

/**
 * Where "Add panel" puts the new panel with no slot selected (#805): after the selected panel,
 * after the selected page's last panel, or first, as with the cover or nothing selected. A panel
 * out of the comic has no place in its order, so it adds first too.
 */
const addIndex = (comic: Comic, selection: Selection) => {
	if (selection._tag === 'Panel') {
		return panelPlace(comic, selection.panelId)?.number ?? 0;
	}
	return selection._tag === 'Page' ? indexAt(comic, { page: selection.page - 1, slot: null }) : 0;
};

/** The image format's status line, always here so a screen reader hears each change. */
const formatStatus = <M>(h: Html.H<M>, status: typeof FormatStatusSchema.Type | null) => {
	const line = h.p.attr('role', 'status');
	switch (status) {
		case 'saved':
			return line.class(styles.hint).children(m.imageFormatSaved());
		case 'notSaved':
			return line.class(styles.error).children(m.imageFormatNotSaved());
		case null:
			return line;
	}
};

/**
 * The comic's workspace (docs/v2/ux-proposal.md, "Comic workspace"): a top bar, the
 * storyboard, the stage and the inspector, all drawn from the one comic. The App keys it
 * by the comic, so moving between panels keeps the title being edited and the tab picked.
 */
export const WorkspaceNoDeps = Html.component({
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
}).make({
	// A new selection opens the tab it belongs in: a character the Cast tab, else the Panel tab.
	onPropsChange: (props, previous) => {
		const tab =
			selectionKey(props.selection) === selectionKey(previous.selection)
				? null
				: tabFor(props.selection);
		const steps = comicSteps(previous.comic, props.comic);
		return tab === null && steps.length === 0 && props.drawing === previous.drawing
			? undefined
			: WorkspaceMessage.ChangedProps({ tab, steps });
	},
	init: ($) => ({
		draftTitle: null,
		renaming: false,
		titleError: null,
		tab: tabFor($.props.selection),
		// An address opens its panel or page as phoneSheets would (#810).
		sheet: $.props.selection._tag === 'Panel' || $.props.selection._tag === 'Page',
		list: $.props.selection._tag === 'Character' ? 'cast' : null,
		draft: '',
		details: false,
		shareOpen: false,
		pickedFormat: null,
		formatStatus: null,
		deleting: null,
		deleteFailed: false,
		focus: null,
		libraryTip: false,
		deleteTip: false,
		sidePanels: null,
		add: null,
		drawNext: null,
		wide: false,
		large: false,
		over: null,
		measured: false,
		zoom: 100,
		fit: 0,
		near: [],
		barTip: null,
		drawingElapsed: 0,
		drag: null,
		moveOpen: false,
		moveHere: null,
		slot: null,
		moving: false,
		moveFailed: false,
		landing: null,
		snapped: null,
		inking: inkingFrom($.props.comic, $.props.drawing),
		boxEdit: null,
		boxSaving: false,
		boxFailed: false,
		// Only the fixes still in place: one undone before the editor was left isn't undone twice.
		history: { ...EMPTY_HISTORY, undo: stepsInPlace($.props.undoable ?? [], $.props.comic) },
		looksRestored: 0,
		expecting: [],
		said: null,
	}),
	subscriptions: ({ model, props }) => [
		// The larger breakpoint first: answered the other way round, a large screen is for a moment
		// wide and not yet large, so its side panels hide and show again (#971).
		HtmlSubscription.onMediaQuery(LARGE, (large) => WorkspaceMessage.ChangedLarge({ large })),
		HtmlSubscription.onMediaQuery(WIDE, (wide) => WorkspaceMessage.ChangedWide({ wide })),
		// Outside a text field, and with no dialog open; in a field the browser undoes the typing.
		// While side panels are over the canvas, Escape closes them, unless a menu or dialog in
		// them took it (#811). One table, as the document has one keydown listener per instance.
		HtmlSubscription.shortcuts(
			model.over === null ? UNDO_SHORTCUTS : [...UNDO_SHORTCUTS, CLOSE_OVER],
			{ preventDefault: true },
		),
		// A landed panel says so for a moment only (#829). Time comes from the Clock.
		model.snapped !== null &&
			Subscription.make(
				`snap-${model.snapped}`,
				Stream.fromEffect(Effect.sleep(SNAP_SHOWN)).pipe(
					Stream.map(() => WorkspaceMessage.SnapFaded()),
				),
			),
		// A new image is inked, coloured and lands, then only the image is left (#824).
		model.inking.inked !== null &&
			Subscription.make(
				`ink-${model.inking.inked.panelId}`,
				Stream.fromEffect(Effect.sleep(INK_SHOWN)).pipe(Stream.map(() => WorkspaceMessage.Inked())),
			),
		// The canvas's clock on the panel being drawn: it starts at 0:00 with each drawing, as the
		// drawing goes null between two (#804). Time comes from the Clock, for TestClock.
		props.drawing !== null &&
			Subscription.make(
				'drawingClock',
				Stream.fromEffect(Effect.sleep('1 second')).pipe(
					Stream.forever,
					Stream.scan(
						() => 0,
						(elapsed: number) => elapsed + 1,
					),
					Stream.map((elapsed) => WorkspaceMessage.TickedDrawing({ elapsed })),
				),
			),
		// A drag ends wherever the pointer is released, so the listeners run only while one is held.
		model.drag !== null &&
			HtmlSubscription.onDocument('pointerup', () => WorkspaceMessage.ReleasedCanvasPointer()),
		model.drag !== null &&
			HtmlSubscription.onDocument('pointercancel', () => WorkspaceMessage.CancelledCanvasPointer()),
	],
	update: {
		ChangedTitle: ($, { text }) => $.evolve({ draftTitle: () => text, titleError: () => null }),
		// Enter or leaving the field saves, at once (#806); spaces around the title go, and an empty
		// one is refused next to the field, keeping the old title (REQ-398).
		SubmittedTitle: ($) => {
			const { draftTitle } = $.model;
			if (draftTitle === null || $.model.renaming) {
				return $.model;
			}
			const title = Schema.decodeUnknownOption(ComicTitleSchema)(draftTitle);
			if (title._tag === 'None') {
				return $.evolve({ titleError: () => 'empty' as const });
			}
			if (title.value === $.props.comic.title) {
				return $.evolve({ draftTitle: () => null, titleError: () => null });
			}
			const step = titleStep($.props.comic.title, title.value);
			return $.evolve({ renaming: true }).run(
				RenameComic.make({ comicId: $.props.comic.id, title: title.value }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.RenamedComic({ step }),
						onFailure: () => WorkspaceMessage.FailedRename(),
					}),
					// The new title is in the comic before the draft goes, so it never flashes back.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// Escape puts the title back, and nothing is saved (REQ-398-3).
		CancelledTitle: ($) => $.evolve({ draftTitle: () => null, titleError: () => null }),
		RenamedComic: ($, { step }) =>
			$.evolve({
				draftTitle: () => null,
				renaming: false,
				titleError: () => null,
				history: (history) => recorded(history, step),
				said: () => null,
			}),
		FailedRename: ($) => $.evolve({ renaming: false, titleError: () => 'notSaved' as const }),
		// A pending add is for the tab it switched to: a later visit doesn't open it again (#805).
		PickedTab: ($, { tab }) => $.evolve({ tab, add: () => null }),
		// Closing the sheet keeps the selection, and focus goes back to it on the canvas: its link
		// there was drawn anew as it was chosen, so the Dialog can't find it.
		ClosedSheet: ($) => {
			const { selection } = $.props;
			const closed = $.evolve({ sheet: false });
			if (selection._tag === 'Panel') {
				return closed.run(focusOn(canvasPanelRef(selection.panelId)));
			}
			return selection._tag === 'Page'
				? closed.run(focusOn(canvasPageRef(selection.page)))
				: closed;
		},
		OpenedList: ($, { list }) => $.evolve({ list: () => list }),
		ClosedList: ($) => {
			const { list } = $.model;
			const closed = $.evolve({ list: () => null, add: () => null });
			return list === null ? closed : closed.run(focusOn(ListButton[list]));
		},
		ChangedDraft: ($, { text }) => $.evolve({ draft: () => text }),
		// The Redraw box opens with what was typed, and the sheet's field empties (#810).
		PressedRedraw: ($) =>
			$.evolve({ draft: () => '' }).emit(
				WorkspaceEvents.AskedDraw({ instructions: $.model.draft.trim() }),
			),
		ShowedLibraryTip: ($, { open }) => $.evolve({ libraryTip: open }),
		ShowedDeleteTip: ($, { open }) => $.evolve({ deleteTip: open }),
		OpenedDetails: ($) =>
			$.evolve({
				details: true,
				list: () => null,
				pickedFormat: () => null,
				formatStatus: () => null,
			}),
		ClosedDetails: ($) => $.evolve({ details: false }),
		OpenedShare: ($) => $.evolve({ shareOpen: true }),
		ClosedShare: ($) => $.evolve({ shareOpen: false }),
		PickedShare: ($, { value }) => {
			const closed = $.evolve({ shareOpen: false });
			const { title, comic } = $.props;
			if (value === MORE_SETTINGS) {
				return closed.run(Navigation.Settings.push().pipe(Command.asNoop));
			}
			const action = shareActionOf(value);
			if (action._tag === 'None') {
				return closed;
			}
			return action.value === 'backup'
				? closed.run(ExportComic.make({ title, comic }))
				: closed.run(DownloadComic.make({ title, comic }));
		},
		// A pick applies at once, with no Save button, as Settings' choices do (REQ-103-1).
		PickedImageFormat: ($, { value }) => {
			// A stored "Landscape only" comic is in Pages mode, so picking Pages leaves it be.
			const format = Schema.decodeUnknownOption(ComicModeSchema)(value);
			const shown = modeOf($.model.pickedFormat ?? $.props.comic.imageFormat);
			if (format._tag === 'None' || format.value === shown) {
				return $.model;
			}
			return $.evolve({ pickedFormat: () => format.value, formatStatus: () => null }).run(
				SetImageFormat.make({ comicId: $.props.comic.id, imageFormat: format.value }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.SavedImageFormat(),
						onFailure: () => WorkspaceMessage.FailedImageFormat(),
					}),
					// The pick shows as the comic's format before the status says it is saved.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		SavedImageFormat: ($) => $.evolve({ formatStatus: () => 'saved' as const }),
		// The choice goes back to the format the comic still has.
		FailedImageFormat: ($) =>
			$.evolve({ pickedFormat: () => null, formatStatus: () => 'notSaved' as const }),
		AskedDeletePanel: ($) => {
			const { selection } = $.props;
			return selection._tag === 'Panel'
				? $.evolve({ deleting: () => selection.panelId, deleteFailed: () => false })
				: $.model;
		},
		CancelledDeletePanel: ($) =>
			$.evolve({ deleting: () => null }).run(
				HtmlCommand.focus(DeletePanelButton, () => Component.noop),
			),
		/**
		 * The stage moves first, to the panel before it, else the one after, else the cover; then
		 * the panel goes. Deleting first would leave the address naming a panel that is gone.
		 */
		ConfirmedDeletePanel: ($) => {
			const { comic } = $.props;
			const panelId = $.model.deleting;
			const place = panelId === null ? null : panelPlace(comic, panelId);
			if (panelId === null || place === null) {
				return $.evolve({ deleting: () => null });
			}
			const opens = place.previous ?? place.next;
			// Focus goes to the panel that takes its number, else the one before (REQ-225-4).
			const focus = (place.next ?? place.previous)?.id ?? 'cover';
			const move = opens
				? Navigation.Panel.push({ params: { comicId: comic.id, panelId: opens.id } })
				: Navigation.Comic.push({ params: { comicId: comic.id } });
			return $.evolve({ deleting: () => null }).run(
				move.pipe(Command.as(WorkspaceMessage.MovedAway({ panelId, focus }))),
			);
		},
		MovedAway: ($, { panelId, focus }) =>
			$.run(
				DeletePanel.make({ comicId: $.props.comic.id, panelId }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.DeletedPanel({ focus }),
						onFailure: () => WorkspaceMessage.FailedDeletePanel(),
					}),
					Command.afterRefetch('10 seconds'),
				),
			),
		DeletedPanel: ($, { focus }) =>
			$.evolve({
				focus: (previous) => ({ target: focus, seq: (previous?.seq ?? 0) + 1 }),
			}),
		FailedDeletePanel: ($) => $.evolve({ deleteFailed: () => true }),
		// The panel image's controls take focus; the App holds it, so it is asked (#795).
		PressedDraw: ($) => $.emit(WorkspaceEvents.AskedDraw({ instructions: '' })),
		// "Draw" on a panel's sketch (#830): the panel image draws what is selected, so a panel
		// that isn't is selected first, and asked for once it is (ChangedProps).
		PressedSketchDraw: ($, { panelId }) => {
			const { selection, comic } = $.props;
			return selection._tag === 'Panel' && selection.panelId === panelId
				? $.emit(WorkspaceEvents.AskedDraw({ instructions: '' }))
				: $.evolve({ drawNext: () => panelId }).run(
						Navigation.Panel.push({ params: { comicId: comic.id, panelId } }).pipe(Command.asNoop),
					);
		},
		// The panel image draws them, one after another in the status bar; the App holds it (#898).
		PressedDrawLandscapes: ($) =>
			$.props.drawing === null ? $.emit(WorkspaceEvents.AskedLandscapes()) : $.model,
		// The storyboard's add box, for where the selection says the new panel goes (#805). The
		// Pages list holds the request's card, so it is the tab shown.
		PressedAddPanel: ($) => {
			const { comic, selection } = $.props;
			const slot = selectedSlot($.model, selection);
			const target = slot
				? { index: indexAt(comic, slot), place: slot }
				: { index: addIndex(comic, selection) };
			return $.evolve(openAddBox($.model, target));
		},
		AskedAddPanelAt: ($, { place }) =>
			$.evolve(openAddBox($.model, { index: indexAt($.props.comic, place), place })),
		// Shown at once; the stored choice follows for the next visit, and a failed write only
		// leaves it unstored.
		ToggledSidePanels: ($) => {
			// On a medium screen the panels open over the canvas, with focus in the left one, and
			// the stored choice is for wide screens (#811).
			if (isMedium($.model)) {
				return $.model.over === 'both'
					? $.evolve({ over: () => null })
					: $.evolve({ over: () => 'both' as const }).run(focusOn(LeftPanel));
			}
			const sidePanels =
				sidePanelsOf($.model.sidePanels, $.queries.sidePanels) === 'hidden' ? 'shown' : 'hidden';
			// The toggle is drawn somewhere else once they hide or show, so focus follows it (#979).
			return $.evolve({ sidePanels: () => sidePanels }).run(
				SaveSidePanels.make({ sidePanels }).pipe(Command.as(WorkspaceMessage.SavedSidePanels())),
				focusOn(PanelsToggle),
			);
		},
		SavedSidePanels: ($) => $.model,
		ChangedWide: ($, { wide }) => $.evolve({ wide, measured: true }),
		ChangedLarge: ($, { large }) => $.evolve({ large, over: () => null }),
		// Focus goes back to what opened them: the toggle, or the selection on the canvas.
		ClosedOver: ($) => {
			const closed = $.evolve({ over: () => null });
			if ($.model.over === 'both') {
				return closed.run(focusOn(PanelsToggle));
			}
			const { selection } = $.props;
			return selection._tag === 'Panel'
				? closed.run(focusOn(canvasPanelRef(selection.panelId)))
				: closed;
		},
		TickedDrawing: ($, { elapsed }) => $.evolve({ drawingElapsed: () => elapsed }),
		PressedZoomIn: ($) => $.evolve({ zoom: zoomStep($.model.zoom, 1) }),
		PressedZoomOut: ($) => $.evolve({ zoom: zoomStep($.model.zoom, -1) }),
		// The canvas measures the comic, and answers with the zoom that fits it.
		PressedZoomFit: ($) => $.evolve({ fit: $.model.fit + 1 }),
		FittedCanvas: ($, { zoom }) =>
			$.evolve({ zoom: Math.min(ZOOM.max, Math.max(ZOOM.fitMin, zoom)) }),
		ShowedBarTip: ($, { tip }) => $.evolve({ barTip: () => tip }),
		// The press waits for the pointer to move: a click on the panel stays a click (#799).
		PressedCanvasPanel: ($, { panelId, x, y }) =>
			$.model.wide && !$.model.moving
				? $.evolve({ drag: () => ({ panelId, x, y, moved: false, over: null }) })
				: $.model,
		MovedCanvasPointer: ($, { x, y }) => {
			const { drag } = $.model;
			return drag === null || Math.hypot(x - drag.x, y - drag.y) < DRAG_THRESHOLD
				? $.model
				: $.evolve({ drag: (current) => current && { ...current, moved: true } });
		},
		// The panel's own place is no drop target: moving it there changes nothing.
		EnteredCanvasPlace: ($, { place }) => {
			const { drag } = $.model;
			if (drag === null || !drag.moved) {
				return $.model;
			}
			const to = moveOf($.props.comic, drag.panelId, place, true);
			return $.evolve({
				drag: (current) => current && { ...current, over: to === undefined ? null : place },
			});
		},
		LeftCanvasPlace: ($, { place }) => {
			const over = $.model.drag?.over;
			return over === null || over === undefined || !samePlace(over, place)
				? $.model
				: $.evolve({ drag: (current) => current && { ...current, over: null } });
		},
		// A drop outside every slot (or a press that never moved) changes nothing (REQ-713-6).
		ReleasedCanvasPointer: ($) => {
			const { drag } = $.model;
			const ended = $.evolve({ drag: () => null });
			const to = drag?.over ? moveOf($.props.comic, drag.panelId, drag.over, true) : undefined;
			return drag === null || to === undefined || $.model.moving
				? ended
				: ended
						// The place is saved at the drop; the landing only follows it (#829).
						.evolve({ moving: true, moveFailed: false, landing: () => drag.panelId })
						.run(moveOnCanvas($.props.comic.id, drag.panelId, to));
		},
		CancelledCanvasPointer: ($) => $.evolve({ drag: () => null }),
		// Pressing the selected slot again unselects it.
		PressedSlot: ($, { place }) => {
			const current = selectedSlot($.model, $.props.selection);
			const same = current !== null && current.page === place.page && current.slot === place.slot;
			return $.evolve({
				slot: () => (same ? null : { place, under: selectionKey($.props.selection) }),
			});
		},
		OpenedMove: ($) => $.evolve({ moveOpen: true }),
		ClosedMove: ($) => $.evolve({ moveOpen: false }),
		// The keyboard path for dragging a panel on the canvas, as in the Pages list (REQ-594-4).
		PickedMove: ($, { panelId, value }) => {
			const closed = $.evolve({ moveOpen: false });
			const to = moveFrom(value);
			return to === undefined || $.model.moving
				? closed
				: closed
						.evolve({ moving: true, moveFailed: false })
						.run(moveOnCanvas($.props.comic.id, panelId, to));
		},
		OpenedMoveHere: ($, { place }) => $.evolve({ moveHere: () => place }),
		ClosedMoveHere: ($) => $.evolve({ moveHere: () => null }),
		PickedMoveHere: ($, { place, panelId }) => {
			const closed = $.evolve({ moveHere: () => null });
			return $.model.moving
				? closed
				: closed
						.evolve({ moving: true, moveFailed: false })
						.run(moveOnCanvas($.props.comic.id, panelId, { _tag: 'Place', to: place }));
		},
		// Focus follows the moved panel to its place on the canvas.
		MovedOnCanvas: ($, { panelId }) =>
			$.evolve({ moving: false, landing: () => null, snapped: () => panelId }).run(
				HtmlCommand.focus(canvasPanelRef(panelId), () => Component.noop),
			),
		SnapFaded: ($) => $.evolve({ snapped: () => null }),
		Inked: ($) => $.evolve({ inking: (inking) => ({ ...inking, inked: null }) }),
		FailedMoveOnCanvas: ($) => $.evolve({ moving: false, moveFailed: true, landing: () => null }),
		// A box on the canvas opens its text in place (#800, REQ-019, REQ-020).
		StartedBoxEdit: ($, { panelId, kind, index }) => {
			const panel = $.props.comic.panels.find(({ id }) => id === panelId);
			const text = kind === 'caption' ? panel?.captions[index] : panel?.dialogue[index]?.text;
			return text === undefined || $.model.boxSaving
				? $.model
				: $.evolve({
						boxEdit: () => ({ panelId, kind, index, text, empty: false }),
						inking: (inking) => ({ ...inking, inked: null }),
						boxFailed: false,
					}).run(HtmlCommand.focus(CanvasBoxField, () => Component.noop));
		},
		ChangedBoxEdit: ($, { text }) =>
			$.evolve({ boxEdit: (edit) => edit && { ...edit, text, empty: false } }),
		CancelledBoxEdit: ($) => {
			const edit = $.model.boxEdit;
			return edit === null ? $.model : $.evolve({ boxEdit: () => null }).run(focusBox(edit));
		},
		// One edit, one write; an empty box is refused where it is typed.
		SubmittedBoxEdit: ($) => {
			const edit = $.model.boxEdit;
			if (edit === null || $.model.boxSaving) {
				return $.model;
			}
			const text = Schema.decodeUnknownOption(PanelTextSchema)(edit.text);
			if (text._tag === 'None') {
				return $.evolve({ boxEdit: () => ({ ...edit, empty: true }) });
			}
			const change = {
				_tag: 'Edit',
				kind: edit.kind,
				index: edit.index,
				text: text.value,
			} as const;
			// The text as it was, taken before the write, is what Undo puts back (#808).
			const step = panelTextStep($.props.comic, edit.panelId, change);
			return $.evolve({ boxSaving: true, boxFailed: false }).run(
				ChangePanelText.make({ comicId: $.props.comic.id, panelId: edit.panelId, change }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.KeptBoxEdit({ step }),
						onFailure: () => WorkspaceMessage.FailedBoxEdit(),
					}),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		// Focus goes back to the box, which now shows the new text.
		RecordedStep: ($, { step }) =>
			$.evolve({ history: (history) => recorded(history, step), said: () => null }),
		// The history moves at once, so a quick second press takes the next step; the writes run
		// one after another, in the order pressed (RestoreText's queue).
		PressedStep: ($, { direction }) => {
			const next = nextStep($.model.history, $.props.comic, direction);
			if (next === null) {
				return $.model;
			}
			return $.evolve({
				history: () => next.history,
				said: () => null,
				expecting: (states) => [...states, next.state],
			}).run(
				RestoreText.make({ comicId: $.props.comic.id, state: next.state }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.TookStep({ direction, step: next.step }),
						onFailure: () => WorkspaceMessage.FailedStep({ direction, state: next.state }),
					}),
					Command.afterRefetch(REDRAWN),
				),
			);
		},
		TookStep: ($, { direction, step }) =>
			$.evolve({
				said: () => ({ direction, step }),
				// What was picked here would hide what Undo or Redo put back.
				looksRestored: (count) => (step.before._tag === 'Looks' ? count + 1 : count),
				pickedFormat: (picked) => (step.before._tag === 'ImageFormat' ? null : picked),
				formatStatus: (status) => (step.before._tag === 'ImageFormat' ? null : status),
				expecting: (states) =>
					withoutState(states, direction === 'undo' ? step.before : step.after),
			}),
		// The step couldn't be taken, as its panel is gone: it is dropped.
		FailedStep: ($, { direction, state }) =>
			$.evolve({
				history: (history) => withoutLast(history, direction),
				expecting: (states) => withoutState(states, state),
			}),
		// A change Undo or Redo made itself is no new step; any other is the next to undo.
		ChangedProps: ($, { tab, steps }) => {
			const made = steps.filter(
				({ after }) => !$.model.expecting.some((state) => sameState(state, after)),
			);
			const recording = {
				history: (history: typeof TextHistorySchema.Type) => made.reduce(recorded, history),
				expecting: (states: ReadonlyArray<TextState>) =>
					steps.reduce((left, { after }) => withoutState(left, after), states),
				said: (said: (typeof WorkspaceModel.Type)['said']) => (made.length === 0 ? said : null),
				inking: (inking: Inking) =>
					inkingAfter(inking, $.props.comic, $.props.drawing, tab !== null),
			};
			if (tab === null) {
				return $.evolve(recording);
			}
			const { selection } = $.props;
			// A new selection opens its tab; a pending add is for the tab it switched to, so a later
			// visit doesn't open it again (#805).
			const opened = $.evolve({
				...recording,
				tab: () => tab,
				add: () => null,
				...phoneSheets($.model, selection),
				// On a medium screen what is selected opens over the canvas, at the right (#811).
				over: (over) => (isMedium($.model) && over === null ? 'right' : over),
				drawNext: () => null,
			});
			// The panel whose sketch said "Draw" is selected now, so it is drawn (#830).
			if (selection._tag === 'Panel' && selection.panelId === $.model.drawNext) {
				return opened.emit(WorkspaceEvents.AskedDraw({ instructions: '' }));
			}
			// A page chosen from the Pages list: the list closes, and focus goes to its label.
			return $.model.list !== null && selection._tag === 'Page'
				? opened.run(focusOn(canvasPageRef(selection.page)))
				: opened;
		},
		KeptBoxEdit: ($, { step }) => {
			const edit = $.model.boxEdit;
			const done = $.evolve({
				boxEdit: () => null,
				boxSaving: false,
				history: (history) => recorded(history, step),
				said: () => null,
			});
			return edit === null ? done : done.run(focusBox(edit));
		},
		// What was typed stays, to try again.
		FailedBoxEdit: ($) => $.evolve({ boxSaving: false, boxFailed: true }),
		CameNear: ($, { page }) =>
			$.model.near.includes(page) ? $.model : $.evolve({ near: (near) => [...near, page] }),
	},
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const { comic, selection, title } = h.props;
		// Between a phone and about 80em the side panels open over the canvas (#811).
		const medium = isMedium(model);
		// The top bar: the title, editable in place, what kind of comic it is, and Read.
		const titleError =
			model.titleError === 'empty'
				? m.titleRequired()
				: model.titleError === 'notSaved'
					? m.titleNotSaved()
					: null;
		// The title, cut to one line beside the panel's buttons from 48em; a screen reader hears
		// all of it (#900). Under it, where the comic is kept.
		const titleArea = h.div
			.class(styles.titleRow)
			.children(
				h.h1.class(styles.title).children(title),
				h.p.class(styles.saved).children(m.savedInBrowser()),
			);
		// The title, renamed in Cover and settings (#806): Enter or leaving the field saves it.
		const titleField = h.form
			.class(styles.titleForm)
			.attr('novalidate', '')
			.on('submit', WorkspaceMessage.SubmittedTitle())
			.children(
				h.label.class(styles.label).attr('for', 'workspace-title').children(m.titleLabel()),
				h.input
					.class(styles.titleInput)
					.attrs({
						id: 'workspace-title',
						type: 'text',
						autocomplete: 'off',
						'aria-invalid': titleError === null ? 'false' : 'true',
						...(titleError !== null && { 'aria-describedby': 'workspace-title-error' }),
					})
					.value(model.draftTitle ?? comic.title)
					.on('input', ({ value }) => WorkspaceMessage.ChangedTitle({ text: value }))
					.on('change', () => WorkspaceMessage.SubmittedTitle())
					// Escape abandons the change (REQ-398-3).
					.on('keydown', ({ key }) =>
						key === 'Escape' ? WorkspaceMessage.CancelledTitle() : undefined,
					),
				titleError === null
					? null
					: h.p
							.class(styles.error)
							.attrs({ id: 'workspace-title-error', role: 'alert' })
							.children(titleError),
			);

		// Cover and settings (#806): the title, the image format (REQ-103-1) and the looks of its
		// boxes (REQ-498), each applied at once, then what was fixed when the comic was made.
		// A phone's sheets wait for the breakpoint, so none opens on a wide screen (#810).
		const phone = model.measured && !model.wide;
		// A phone's panel or cover sheet starts with what should change (or anything to add, before
		// the first image, #983) and Redraw, which opens the
		// Redraw box with it, and gets focus back from it (#802, #810).
		const draftRow = (image: Comic['cover']) =>
			h.form
				.class(styles.draftRow)
				.attr('novalidate', '')
				.on('submit', WorkspaceMessage.PressedRedraw())
				.children(
					h.input
						.class(kit.field)
						.attrs({
							type: 'text',
							'aria-label': briefLabel(image),
							placeholder: briefLabel(image),
						})
						.value(model.draft)
						.on('input', ({ value }) => WorkspaceMessage.ChangedDraft({ text: value })),
					h.button
						.class(kit.primary)
						.attrs({ type: 'submit', id: DRAW_BUTTON_ID, 'aria-haspopup': 'dialog' })
						.children(image === undefined ? m.draw() : m.redraw()),
				);
		// Panels with a portrait and no landscape, after a switch to Pages (#898): how many, and a
		// way to draw them all. Nothing draws by itself, since each landscape costs a drawing.
		const needLandscape = panelsNeedingLandscape(comic).length;
		const landscapes =
			needLandscape === 0
				? null
				: h.div.class(styles.landscapes).children(
						h.p.class(styles.hint).children(m.landscapesNeeded({ count: needLandscape })),
						h.button
							.class(kit.button)
							.attrs({
								type: 'button',
								...(h.props.drawing !== null && { 'aria-disabled': 'true' }),
							})
							.on('click', WorkspaceMessage.PressedDrawLandscapes())
							.children(m.drawAllLandscapes()),
					);
		const settings = [
			// On a phone the cover's sheet starts with its drawing, as a panel's does.
			phone && comic.layout !== 'strip' ? draftRow(comic.cover) : null,
			titleField,
			ChoiceGroup(h, {
				id: 'image-format',
				title: m.comicMode(),
				value: modeOf(model.pickedFormat ?? comic.imageFormat),
				choices: COMIC_MODES.map(({ value, label, hint }) => ({
					value,
					label: label(),
					hint: hint(),
				})),
				onPick: (value) => WorkspaceMessage.PickedImageFormat({ value }),
			}),
			formatStatus(h, model.formatStatus),
			landscapes,
			BoxLooksForm(h, { key: `looks-${model.looksRestored}`, props: { comic } }),
			ComicFacts(h, { key: 'facts', props: { comic } }),
		];
		// Cover and settings in a sheet: a quick strip's, which has no cover to select, from a button
		// in its Pages list, and on a phone also the cover's, as it is chosen (#806, #810).
		const detailsSheet = (trigger: boolean) =>
			Drawer(h, {
				key: 'details',
				props: { open: model.details, swipeDirection: 'down' },
				onEmit: {
					RequestedOpen: () => WorkspaceMessage.OpenedDetails(),
					RequestedClose: () => WorkspaceMessage.ClosedDetails(),
					Snapped: () => undefined,
					Settled: () => undefined,
				},
				view: (drawer) =>
					h.div
						.class(styles.detailsHost)
						.children(
							trigger
								? drawer.trigger(h.button.class(kit.button)).children(m.coverAndSettings())
								: null,
							drawer
								.portal(h.div)
								?.children(
									drawer.backdrop(h.div.class(kit.backdrop)),
									drawer
										.viewport(h.div.class(styles.sheetViewport))
										.children(
											drawer
												.popup(h.div.class(styles.sheet))
												.children(
													drawer.title(h.h2.class(styles.heading)).children(m.coverAndSettings()),
													drawer.content(h.div.class(styles.sheetContent)).children(...settings),
													drawer.close(h.button.class(kit.button)).children(m.close()),
												),
										),
								),
						),
			});
		// A quick strip has no cover, so its Pages list has a button for them: from 48em a sheet,
		// on a phone one outside the list, which closes as it opens. Any other comic's list starts
		// with its "Cover and settings" row, which selects the cover (#806, #892).
		const details =
			comic.layout !== 'strip'
				? null
				: model.wide
					? detailsSheet(true)
					: h.button
							.class(kit.button)
							.attr('type', 'button')
							.on('click', WorkspaceMessage.OpenedDetails())
							.children(m.coverAndSettings());

		// The Library button: an icon, named in a tooltip (docs/canvas-editor/design.md, "Editor").
		const libraryLink = Tooltip(h, {
			props: { open: model.libraryTip, delay: 300 },
			onEmit: {
				RequestedOpen: () => WorkspaceMessage.ShowedLibraryTip({ open: true }),
				RequestedClose: () => WorkspaceMessage.ShowedLibraryTip({ open: false }),
			},
			view: (tip) =>
				h.span
					.class(styles.tipHost)
					.children(
						tip
							.trigger(
								h.a
									.class(kit.iconButton)
									.attrs({ href: AppRoute.Library.href(), 'aria-label': m.library() }),
							)
							.children(icon(h, LibraryBig)),
						tip
							.positioner(h.div.class(styles.tipPositioner))
							.children(tip.popup(h.div.class(kit.tip)).children(m.library())),
					),
		});

		// The side panels' toggle, at the top of the left panel, or beside the title while they are
		// hidden (#900). A phone has none. On a medium screen it says what it does with the panels
		// over the canvas (#811). An icon, named in a tooltip.
		const sidePanels = medium
			? model.over === 'both'
				? 'shown'
				: 'hidden'
			: sidePanelsOf(model.sidePanels, h.queries.sidePanels);
		const toggleName = sidePanels === 'hidden' ? m.showSidePanels() : m.hideSidePanels();
		// Hidden on a large screen, nothing of the side panels shows, their headers neither; the
		// toggle is then last in the bottom bar (#979). A medium screen keeps its title bar.
		const panelsGone = !phone && !medium && sidePanels === 'hidden';
		const panelsToggle = Tooltip(h, {
			key: 'panels-tip',
			props: { open: model.barTip === 'panels', delay: 300 },
			onEmit: {
				RequestedOpen: () => WorkspaceMessage.ShowedBarTip({ tip: 'panels' }),
				RequestedClose: () => WorkspaceMessage.ShowedBarTip({ tip: null }),
			},
			view: (tip) =>
				h.span
					.class(styles.tipHost)
					.children(
						tip
							.trigger(
								h.button
									.class(kit.iconButton, styles.panelsToggle)
									.ref(PanelsToggle)
									.attrs({ type: 'button', 'aria-label': toggleName })
									.on('click', WorkspaceMessage.ToggledSidePanels()),
							)
							.children(icon(h, sidePanels === 'hidden' ? PanelLeftOpen : PanelLeftClose)),
						tip
							.positioner(h.div.class(styles.tipPositioner))
							.children(tip.popup(h.div.class(kit.tip)).children(toggleName)),
					),
		});

		// Read and Export, at the top of the right panel. Printing belongs to the Reader, which
		// prints the comic, not the editor (REQ-89).
		const actions = h.div.class(styles.barEnd).children(
			h.a
				.class(kit.button)
				.attr('href', AppRoute.Reader.href({ params: { comicId: comic.id } }))
				.children(m.read()),
			// On a phone, More holds the ways out and Settings, which the left panel has from 48em.
			shareMenu(h, {
				key: 'share',
				open: model.shareOpen,
				actions: SHARE_ACTIONS,
				trigger: phone ? m.more() : m.export(),
				triggerClass: kit.button,
				extras: phone ? [{ value: MORE_SETTINGS, label: m.settings() }] : [],
				onOpen: () => WorkspaceMessage.OpenedShare(),
				onClose: () => WorkspaceMessage.ClosedShare(),
				onPick: (value) => WorkspaceMessage.PickedShare({ value }),
			}),
		);

		const storyboard = Storyboard(h, {
			key: 'storyboard',
			props: {
				comic,
				selection,
				drawing: h.props.drawing,
				focus: model.focus,
				add: model.add,
				deletePage: h.props.deletePage,
			},
			// On a phone the cover's row opens Cover and settings, even with the cover already
			// chosen (#892); from 48em they are the cover's right panel.
			onEmit: { ChoseCover: () => (model.wide ? undefined : WorkspaceMessage.OpenedDetails()) },
		});

		const panelStage = (panel: Panel) => {
			const place = panelPlace(comic, panel.id);
			if (!place) {
				return null;
			}
			// At the ends, the move is shown and marked disabled, so the bar keeps its shape.
			const move = (target: Panel | null, label: string) =>
				target === null
					? h.a.class(kit.button).attrs({ role: 'link', 'aria-disabled': 'true' }).children(label)
					: h.a
							.class(kit.button)
							.attr('href', hrefOf(comic.id, { _tag: 'Panel', panelId: target.id }))
							.children(label);
			return h.div
				.class(styles.moves)
				.children(move(place.previous, m.previousPanel()), move(place.next, m.nextPanel()));
		};

		const character =
			selection._tag === 'Character'
				? comic.characters.find(({ id }) => id === selection.characterId)
				: undefined;
		const panel =
			selection._tag === 'Panel'
				? comic.panels.find(({ id }) => id === selection.panelId)
				: undefined;

		const shown = panel ? panelPlace(comic, panel.id) : null;
		// What the bottom bar's Draw or Redraw opens the Redraw box for: the panel or the cover.
		const drawn = panel ? 'panel' : selection._tag === 'Cover' ? 'cover' : null;
		const drawnImage = panel ? panel.image : comic.cover;
		const selectedPage = selection._tag === 'Page' ? selection.page : null;
		// On a wide screen the cover's right panel holds Cover and settings; else the Pages tab does.
		const detailsInRight = model.wide && selection._tag === 'Cover' && comic.layout !== 'strip';
		// "Delete panel": a danger icon named in a tooltip, and it asks first (REQ-013, #801).
		const deleteTitle = (place: NonNullable<typeof shown>) =>
			place.number === null
				? m.deleteOutPanelTitle({ title: place.panel.editorialTitle })
				: m.deletePanelTitle({ number: place.number });
		const deletePanel = (title: string) =>
			h.span.class(styles.tipHost).children(
				Tooltip(h, {
					props: { open: model.deleteTip, delay: 300 },
					onEmit: {
						RequestedOpen: () => WorkspaceMessage.ShowedDeleteTip({ open: true }),
						RequestedClose: () => WorkspaceMessage.ShowedDeleteTip({ open: false }),
					},
					view: (tip) =>
						h.span
							.class(styles.tipHost)
							.children(
								tip
									.trigger(
										h.button
											.class(kit.iconButton, kit.danger)
											.ref(DeletePanelButton)
											.attrs({ type: 'button', 'aria-label': m.deletePanel() })
											.on('click', WorkspaceMessage.AskedDeletePanel()),
									)
									.children(icon(h, Trash2)),
								tip
									.positioner(h.div.class(styles.tipPositioner))
									.children(tip.popup(h.div.class(kit.tip)).children(m.deletePanel())),
							),
				}),
				confirmDialog(h, {
					open: model.deleting !== null,
					title,
					description: m.deletePanelDescription(),
					confirm: m.deletePanel(),
					onCancel: () => WorkspaceMessage.CancelledDeletePanel(),
					onConfirm: WorkspaceMessage.ConfirmedDeletePanel(),
				}),
			);
		// What is selected, above its image's controls: on a phone at the top of the stage, on a
		// wide screen at the top of the right panel, beside the canvas (#796).
		const selectedHead = [
			// The panel's place above its title; an untitled panel is named by its number (REQ-298-1).
			shown
				? h.p
						.class(styles.position)
						.children(
							shown.number === null
								? m.notInComic()
								: m.panelOfTotal({ number: shown.number, total: shown.total }),
						)
				: null,
			h.div.class(styles.headRow).children(
				h.h2
					.class(styles.heading)
					.attr('id', 'workspace-stage')
					.children(
						shown
							? shown.panel.editorialTitle.trim() ||
									(shown.number === null ? m.notInComic() : m.panelNumber({ number: shown.number }))
							: selectedPage !== null
								? m.pageNumber({ number: selectedPage })
								: (character?.name ?? (detailsInRight ? m.coverAndSettings() : m.cover())),
					),
				// A panel's Delete sits beside its name, first of its settings (#801).
				shown ? deletePanel(deleteTitle(shown)) : null,
			),
			shown && model.deleteFailed
				? h.p.class(styles.error).attr('role', 'alert').children(m.panelNotDeleted())
				: null,
			shown && phone ? draftRow(shown.panel.image) : null,
			// The panel's image and its controls, where the Redraw box comes (row 13). A phone's
			// sheet places the image itself, as it may be closing.
			shown ? h.h2.class(styles.heading).children(shown.panel.image ? m.redraw() : m.draw()) : null,
			phone ? null : h.slots.panelImage,
		];
		// The canvas at every width: from 48em it moves and zooms; on a phone its pages stack (#810).
		const stage = h.div.class(styles.stage, styles.canvasStage).children(
			canvasView(h, {
				comic,
				selection,
				revealPage: h.props.revealPage ?? null,
				zoom: model.zoom,
				fit: model.fit,
				onFitted: (zoom) => WorkspaceMessage.FittedCanvas({ zoom }),
				near: model.near,
				onNear: (page) => WorkspaceMessage.CameNear({ page }),
				moves: {
					drag: model.drag,
					landing: model.landing,
					snapped: model.snapped,
					moveHere: model.moveHere,
					onPress: (panelId, x, y) => WorkspaceMessage.PressedCanvasPanel({ panelId, x, y }),
					onMove: (x, y) => WorkspaceMessage.MovedCanvasPointer({ x, y }),
					onEnter: (place) => WorkspaceMessage.EnteredCanvasPlace({ place }),
					onLeave: (place) => WorkspaceMessage.LeftCanvasPlace({ place }),
					selectedSlot: selectedSlot(model, selection),
					onSelectSlot: (place) => WorkspaceMessage.PressedSlot({ place }),
					onOpenMoveHere: (place) => WorkspaceMessage.OpenedMoveHere({ place }),
					onCloseMoveHere: () => WorkspaceMessage.ClosedMoveHere(),
					onMoveHere: (place, panelId) => WorkspaceMessage.PickedMoveHere({ place, panelId }),
				},
				edits: {
					drawing: h.props.drawing,
					drawingTime: formatElapsed(model.drawingElapsed),
					inked: model.inking.inked,
					// Only the selected panel's boxes are editable.
					boxEdit: model.boxEdit?.panelId === panel?.id ? model.boxEdit : null,
					onDraw: (panelId) => WorkspaceMessage.PressedSketchDraw({ panelId }),
					onStartBox: (panelId, kind, index) =>
						WorkspaceMessage.StartedBoxEdit({ panelId, kind, index }),
					onChangeBox: (text) => WorkspaceMessage.ChangedBoxEdit({ text }),
					onCancelBox: () => WorkspaceMessage.CancelledBoxEdit(),
					onSubmitBox: () => WorkspaceMessage.SubmittedBoxEdit(),
				},
			}),
			model.boxFailed
				? h.p.class(styles.error).attr('role', 'alert').children(m.textNotSaved())
				: null,
			model.moveFailed
				? h.p.class(styles.error).attr('role', 'alert').children(m.pagesNotSaved())
				: null,
		);

		// The selected panel's page, or the selected page (#798).
		const pageTools =
			shown || selectedPage !== null
				? PageTools(h, {
						key: `page-tools-${selectionKey(selection)}`,
						props: { comic, panelId: shown?.panel.id ?? null, page: selectedPage },
						onEmit: {
							AskedAddPanel: ({ place }) => WorkspaceMessage.AskedAddPanelAt({ place }),
						},
					})
				: null;
		// The panel's Move to…, its keyboard path on every screen and for a panel out of the comic
		// too: the Pages list has no Move menus (#799, #892).
		const moveTo = shown
			? moveMenu(h, {
					comic,
					panelId: shown.panel.id,
					number: shown.number,
					open: model.moveOpen,
					classes: {
						root: styles.moveMenu,
						trigger: kit.button,
						positioner: styles.movePositioner,
						popup: kit.popup,
						item: kit.item,
					},
					onOpen: () => WorkspaceMessage.OpenedMove(),
					onClose: () => WorkspaceMessage.ClosedMove(),
					onPick: (value) => WorkspaceMessage.PickedMove({ panelId: shown.panel.id, value }),
				})
			: null;
		const panelTab = shown
			? [
					PanelText(h, {
						key: `panel-text-${shown.panel.id}`,
						props: { comic, panelId: shown.panel.id },
						onEmit: { Changed: ({ step }) => WorkspaceMessage.RecordedStep({ step }) },
					}),
				]
			: selectedPage !== null
				? null
				: h.p.class(styles.hint).children(m.pickPanelHint());

		// From 48em the left panel lists the cast and the right panel shows the chosen character;
		// a phone keeps a card per character in the Cast tab (#807).
		const currentId = selection._tag === 'Character' ? selection.characterId : null;
		const castTabView = CastTab(h, {
			key: 'cast',
			props: { comic, currentId, layout: model.wide ? 'one' : 'cards' },
		});
		const castInRight = model.wide && character !== undefined;

		// A strip whose panel images couldn't all be made says which, with a link to each (REQ-583-4).
		const missing = panelsNeedingImage(comic);
		const needsImages =
			missing.length === 0
				? null
				: h.div.class(styles.needsImages).children(
						h.p.children(h.span.attr('aria-hidden', 'true').children('⚠ '), m.stripNeedsImages()),
						h.ul.class(styles.needsImagesList).children(
							missing.map(({ panel, number }) =>
								h.li.key(panel.id).children(
									h.a
										.attr(
											'href',
											AppRoute.Panel.href({
												params: { comicId: comic.id, panelId: panel.id },
											}),
										)
										.children(m.panelNumber({ number })),
								),
							),
						),
					);

		// The bar (#794): the way back, the title and the comic's kind, and Read and Export. On a
		// phone it sticks to the top, with More for Export (#810); from the breakpoint its two ends
		// head the left and the right panel.
		const bar = h.div
			.class(styles.bar)
			.onMount(HeaderHeight())
			.children(
				h.div
					.class(styles.barStart)
					.children(libraryLink, titleArea, phone || panelsGone ? null : panelsToggle),
				actions,
			);

		// A new comic with these characters, in the composer, at the top of the Cast tab (REQ-499-1).
		const newEpisode = h.a
			.class(kit.button)
			.attr('href', AppRoute.Composer.href({ search: { episodeOf: comic.id } }))
			.children(m.newEpisode());

		// What the Pages and the Cast tab hold: the left panel's from 48em, a phone's lists (#810).
		const pagesContent = [
			// What moves with the width sits in a wrapper that is always drawn, so the storyboard
			// keeps its place, and its focus, when the breakpoint answers (#796).
			h.div.class(styles.widthSlot).children(detailsInRight ? null : details),
			needsImages,
			storyboard,
		];
		const castContent = [
			// From 48em "New episode with this cast" sits on the chosen character (#807).
			model.wide ? null : newEpisode,
			// A written comic's cast is the user's to add to; the AI casts the others (REQ-494-8).
			comic.written
				? AddCharacterForm(h, { key: 'add-character', props: { comicId: comic.id } })
				: null,
			model.wide ? castRows(h, comic, currentId) : castTabView,
		];

		// The left panel (#794): Pages, with Comic details first, or Cast; Settings at the bottom.
		const left = LeftTabs(h, {
			// The arrow keys choose as they move, as in the design's tabs (#900).
			props: {
				value: model.tab,
				tabs: LEFT_TABS.map((value) => ({ value })),
				activateOnFocus: true,
			},
			onEmit: { Selected: ({ value }) => WorkspaceMessage.PickedTab({ tab: value }) },
			view: (parts) =>
				parts
					.root(
						h.div
							.class(styles.left)
							.ref(LeftPanel)
							.attr('tabindex', '-1')
							// What lies over the canvas, for bringing the selection into view (#811).
							.attr('data-overlay', medium && model.over === 'both' ? 'start' : undefined),
					)
					.children(
						parts
							.list(h.div.class(styles.tabs).attr('aria-label', m.workspaceTabs()))
							.children(
								LEFT_TABS.map((value) =>
									parts
										.tab({ element: h.button.class(styles.tab), value })
										.children(listName(comic, value)),
								),
							),
						parts
							.panel({ element: h.div.class(styles.tabPanel), value: 'pages' })
							?.children(...pagesContent),
						parts
							.panel({ element: h.div.class(styles.tabPanel), value: 'cast' })
							?.children(...castContent),
						// Settings opens over the comic, which stays open under it (#793).
						h.a
							.class(styles.settingsLink)
							.attr('href', AppRoute.Settings.href())
							.children(icon(h, SettingsIcon), m.settings()),
					),
		});

		// On a phone the Pages and the Cast list open from the bottom bar, as sheets (#810).
		const listSheet = (
			list: LeftTab,
			title: string,
			content: ReadonlyArray<(typeof pagesContent)[number] | (typeof castContent)[number]>,
		) =>
			Drawer(h, {
				key: `list-${list}`,
				props: { open: model.list === list, swipeDirection: 'down', finalFocus: false },
				onEmit: {
					RequestedOpen: () => undefined,
					RequestedClose: () => WorkspaceMessage.ClosedList(),
					Snapped: () => undefined,
					Settled: () => undefined,
				},
				view: (drawer) =>
					h.div
						.class(styles.detailsHost)
						.children(
							drawer
								.portal(h.div)
								?.children(
									drawer.backdrop(h.div.class(kit.backdrop)),
									drawer
										.viewport(h.div.class(styles.sheetViewport))
										.children(
											drawer
												.popup(h.div.class(styles.sheet, styles.listSheet))
												.children(
													h.div
														.class(styles.sheetHead)
														.children(
															drawer.title(h.h2.class(styles.heading)).children(title),
															drawer
																.close(h.button.class(kit.iconButton))
																.attrs({ type: 'button', 'aria-label': m.close() })
																.children(icon(h, X)),
														),
													drawer.content(h.div.class(styles.sheetContent)).children(...content),
												),
										),
								),
						),
			});

		// A phone's selected panel or page, in a sheet above the bottom bar that leaves the comic
		// usable, so the bar's lists open over it (#810). The panel image slot is drawn in it while
		// it is open, else unseen, as it owns a drawing's status bar (#804).
		const sheetShown = model.sheet && (shown !== null || selectedPage !== null);
		const selectedSheet = Drawer(h, {
			key: 'selected',
			props: { open: sheetShown, modal: false, swipeDirection: 'down', finalFocus: false },
			onEmit: {
				RequestedOpen: () => undefined,
				// Only Close, Escape or a swipe: a press on the comic chooses what the sheet shows.
				RequestedClose: ({ reason }) =>
					reason === 'focus-out' || reason === 'outside-press'
						? undefined
						: WorkspaceMessage.ClosedSheet(),
				Snapped: () => undefined,
				Settled: () => undefined,
			},
			view: (drawer) =>
				h.div.class(styles.detailsHost).children(
					drawer.portal(h.div)?.children(
						drawer.viewport(h.div.class(styles.sheetViewport, styles.panelSheetViewport)).children(
							drawer
								.popup(h.div.class(styles.sheet, styles.panelSheet, overlayStyles.edge))
								.attr('aria-labelledby', 'workspace-stage')
								.children(
									drawer
										.close(h.button.class(kit.iconButton, styles.sheetClose))
										.attrs({ type: 'button', 'aria-label': m.close() })
										.children(icon(h, X)),
									...selectedHead,
									// Only while it is open: as it closes, the image is drawn unseen, so it
									// is in one place at a time.
									sheetShown ? h.slots.panelImage : null,
									panel ? panelStage(panel) : null,
									panelTab,
									pageTools,
									moveTo,
								),
						),
					),
				),
		});
		const phoneRight = h.section
			.class(styles.right)
			.attr('aria-label', m.inspector())
			.children(
				h.props.importedCopy ? h.p.attr('role', 'status').children(m.importedCopy()) : null,
				sheetShown ? null : h.div.class(styles.slotHolder).children(h.slots.panelImage),
				selectedSheet,
			);

		// The right panel: whatever is selected.
		const right = h.section
			.class(styles.right)
			.attr('aria-label', m.inspector())
			.attr('data-overlay', medium && model.over !== null ? 'end' : undefined)
			.children(
				h.props.importedCopy ? h.p.attr('role', 'status').children(m.importedCopy()) : null,
				h.div.class(styles.widthSlot).children(
					// The panel image slot stays drawn: it owns a drawing's status bar, which a panel
					// being drawn keeps while a character is chosen (#804).
					...(castInRight && currentId !== null
						? [castPeek(h, comic, currentId), castTabView, h.slots.panelImage]
						: model.wide
							? [...selectedHead, panel ? panelStage(panel) : null]
							: []),
					// The cover, or nothing picked, shows the comic's own settings (#796, #806).
					...(detailsInRight ? settings : []),
				),
				// The panel's text, then its page's layout and "Take out of the comic" (#801).
				detailsInRight || castInRight ? null : panelTab,
				pageTools,
				moveTo,
			);

		// The bottom bar (#795): the selected panel's Draw or Redraw, Add panel, Undo, Redo and the
		// zoom. One Tab stop, the arrows move along.
		const steps = liveHistory(model.history, comic);
		const can = { undo: steps.undo.length > 0, redo: steps.redo.length > 0 };
		// What Undo or Redo just did, heard once; always here so the change is announced (#808).
		const said = h.p
			.class(styles.visuallyHidden)
			.attr('role', 'status')
			.children(
				model.said &&
					(model.said.direction === 'undo' ? m.undid : m.redid)({
						change: changeWords(comic, model.said.step),
					}),
			);
		const toolbar = Toolbar(h, {
			key: 'toolbar',
			props: { items: toolbarItems(drawn, !phone, can, panelsGone) },
			view: (parts) => {
				/** An icon button whose name, and its shortcut if it has one, shows in a tooltip. */
				const barButton = (
					way: BarTip,
					value: string,
					name: string,
					glyph: typeof Plus,
					onPress: typeof WorkspaceMessage.Type,
					shortcut?: { readonly keys: string; readonly words: string },
					ref?: typeof PanelsToggle,
				) =>
					Tooltip(h, {
						key: `bar-${way}`,
						props: { open: model.barTip === way, delay: 300 },
						onEmit: {
							RequestedOpen: () => WorkspaceMessage.ShowedBarTip({ tip: way }),
							RequestedClose: () => WorkspaceMessage.ShowedBarTip({ tip: null }),
						},
						view: (tip) =>
							h.span.class(styles.tipHost).children(
								Button(h, {
									element: tip.trigger(
										parts.button({
											element: (ref
												? h.button.class(kit.iconButton).ref(ref)
												: h.button.class(kit.iconButton)
											).attrs({
												'aria-label': name,
												...(shortcut ? { 'aria-keyshortcuts': shortcut.keys } : {}),
											}),
											value,
										}),
									),
									onPress,
								}).children(icon(h, glyph)),
								tip
									.positioner(h.div.class(styles.tipPositioner))
									.children(
										tip
											.popup(h.div.class(kit.tip))
											.children(
												shortcut
													? [
															h.span.children(name),
															' ',
															h.kbd.class(styles.shortcut).children(shortcut.words),
														]
													: name,
											),
									),
							),
					});
				// A phone's bar: Pages, Cast and Add panel (#810).
				const listButton = (list: LeftTab, name: string, glyph: typeof Plus) =>
					Button(h, {
						element: parts.button({
							element: h.button
								.class(kit.button, styles.barItem)
								.ref(ListButton[list])
								.attr('aria-haspopup', 'dialog'),
							value: list,
						}),
						onPress: WorkspaceMessage.OpenedList({ list }),
					}).children(icon(h, glyph), name);
				const root = parts
					.root(h.div.class(styles.toolbar).attr('aria-label', m.editorToolbar()))
					.onMount(FooterHeight());
				if (phone) {
					return root.children(
						listButton('pages', listName(comic, 'pages'), PagesIcon),
						listButton('cast', m.inspectorCast(), Users),
						Button(h, {
							element: parts.button({
								element: h.button
									.class(kit.primary, styles.barItem)
									.attrs({ id: ADD_BUTTON_ID, 'aria-haspopup': 'dialog' }),
								value: 'add',
							}),
							onPress: WorkspaceMessage.PressedAddPanel(),
						}).children(icon(h, Plus), m.addPanel()),
					);
				}
				return root.children(
					drawn
						? Button(h, {
								// Opens the Redraw box, which gives focus back here (#802).
								element: parts.button({
									element: h.button
										.class(kit.primary)
										.attrs({ id: DRAW_BUTTON_ID, 'aria-haspopup': 'dialog' }),
									value: 'draw',
								}),
								onPress: WorkspaceMessage.PressedDraw(),
							}).children(drawnImage === undefined ? m.draw() : m.redraw())
						: null,
					// Always offered: it adds where the selection says (#805).
					Button(h, {
						element: parts.button({
							element: h.button
								.class(kit.button)
								.attrs({ id: ADD_BUTTON_ID, 'aria-haspopup': 'dialog' }),
							value: 'add',
						}),
						onPress: WorkspaceMessage.PressedAddPanel(),
					}).children(m.addPanel()),
					parts.separator(h.div.class(styles.separator)),
					barButton(
						'undo',
						'undo',
						m.undo(),
						Undo2,
						WorkspaceMessage.PressedStep({ direction: 'undo' }),
						{ keys: 'Control+Z Meta+Z', words: m.undoShortcut() },
					),
					barButton(
						'redo',
						'redo',
						m.redo(),
						Redo2,
						WorkspaceMessage.PressedStep({ direction: 'redo' }),
						{ keys: 'Control+Shift+Z Meta+Shift+Z', words: m.redoShortcut() },
					),
					// The canvas's zoom, from 48em (#797): minus and plus are icon buttons named
					// in a tooltip; the percentage fits the comic to the window.
					// From the first frame on a screen not yet measured, so the bar doesn't jump (#979).
					!phone
						? [
								parts.separator(h.div.class(styles.separator)),
								barButton('out', 'zoomOut', m.zoomOut(), Minus, WorkspaceMessage.PressedZoomOut()),
								Button(h, {
									element: parts.button({
										element: h.button
											.class(kit.button, styles.zoomValue)
											.attr('aria-label', m.zoomFit({ percent: `${model.zoom}%` })),
										value: 'zoomFit',
									}),
									onPress: WorkspaceMessage.PressedZoomFit(),
								}).children(`${model.zoom}%`),
								barButton('in', 'zoomIn', m.zoomIn(), Plus, WorkspaceMessage.PressedZoomIn()),
							]
						: [],
					panelsGone
						? [
								parts.separator(h.div.class(styles.separator)),
								barButton(
									'panels',
									'panels',
									toggleName,
									PanelLeftOpen,
									WorkspaceMessage.ToggledSidePanels(),
									undefined,
									PanelsToggle,
								),
							]
						: [],
				);
			},
		});

		return h.div.class(styles.root).children(
			h.div
				.class(styles.regions)
				.attr('data-panels', medium ? 'hidden' : sidePanels)
				.attr('data-gone', panelsGone ? '' : undefined)
				// Until the breakpoints have answered, what the right panel holds is a guess (#979).
				.attr('data-measured', model.measured ? '' : undefined)
				.attr('data-over', (medium ? model.over : null) ?? undefined)
				.attr('data-medium', medium ? '' : undefined)
				.children(
					bar,
					phone ? null : left,
					stage,
					// Escape is its keyboard path (#993).
					medium && model.over !== null
						? h.div.class(overlayStyles.scrim).on('click', WorkspaceMessage.ClosedOver())
						: null,
					toolbar,
					phone ? phoneRight : right,
					said,
					phone ? listSheet('pages', listName(comic, 'pages'), pagesContent) : null,
					phone ? listSheet('cast', m.inspectorCast(), castContent) : null,
					phone && comic.layout !== 'strip' ? detailsSheet(false) : null,
				),
		);
	},
});

export const Workspace = WorkspaceNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			RenameComic.layer,
			RestoreText.layer,
			SetImageFormat.layer,
			DeletePanel.layer,
			MovePanel.layer,
			ChangePanelText.layer,
			DownloadComic.layer,
			ExportComic.layer,
			SidePanelsLive,
		),
	),
);
