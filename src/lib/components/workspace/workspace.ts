import { Effect, Layer, Stream } from 'effect';
import { Component, Head, Subscription } from 'effect/ui';
import { HtmlSubscription } from 'effect/ui/html';
import { SidePanelsLive } from '#lib/features/settings/client/side-panels.ts';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { RenameComic } from '#lib/features/comics/client/rename-comic.ts';
import { RestoreText } from '#lib/features/comics/client/restore-text.ts';
import type { TextState } from '#lib/features/comics/contracts/restore-text.ts';
import {
	comicSteps,
	EMPTY_HISTORY,
	recorded,
	sameState,
	stepsInPlace,
	type TextHistorySchema,
} from '#lib/features/comics/client/text-history.ts';
import { SetImageFormat } from '#lib/features/comics/client/set-image-format.ts';
import { DeletePanel } from '#lib/features/panels/client/delete-panel.ts';
import { MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import { DownloadComic } from '../reader/download-comic';
import { selectionKey, tabFor } from './selection';
import { canvasPageRef } from './canvas-refs';
import { inkingAfter, inkingFrom, type Inking } from './inking';
import overlayStyles from './overlay.module.css';
import styles from './workspace.module.css';
import { WorkspaceEvents, WorkspaceMessage } from './workspace/messages';
import { WorkspaceDef, type WorkspaceModel } from './workspace/model';
import { SNAP_SHOWN, moveUpdates } from './workspace/move-updates';
import { INK_SHOWN, panelUpdates } from './workspace/panel-updates';
import { titleUpdates } from './workspace/title-updates';
import { frameUpdates, phoneSheets } from './workspace/frame-updates';
import { focusOn } from './workspace/focus';
import { textUpdates, withoutState } from './workspace/text-updates';
import { frameOf, isMedium } from './workspace/frame';
import { bottomBar } from './workspace/bottom-bar';
import { titleBar } from './workspace/title-bar';
import { leftPanel, listSheet } from './workspace/left-panel';
import { canvasStage } from './workspace/canvas-stage';
import { phoneSelection, rightPanel } from './workspace/right-panel';
import { detailsSheet } from './workspace/cover-settings';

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

/** From the breakpoint the canvas moves and zooms, with side panels; a phone stacks it (#810). */
const WIDE = '(min-width: 48em)';

/**
 * From about 80em the side panels sit beside the canvas, as stored (#795). Between a phone and
 * that they start hidden and open over the canvas, which keeps its room (#811).
 */
const LARGE = '(min-width: 80em)';

/**
 * The comic's workspace (docs/v2/ux-proposal.md, "Comic workspace"): a top bar, the
 * storyboard, the stage and the inspector, all drawn from the one comic. The App keys it
 * by the comic, so moving between panels keeps the title being edited and the tab picked.
 */
export const WorkspaceNoDeps = WorkspaceDef.make({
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
		...titleUpdates,
		...panelUpdates,
		...frameUpdates,
		...moveUpdates,
		...textUpdates,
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
	},
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const at = frameOf(h, model);
		const { comic, medium, panelsGone, phone, sidePanels } = at;
		const [toolbar, said] = bottomBar(h, model, at);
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
					titleBar(h, model, at),
					phone ? null : leftPanel(h, model, at),
					canvasStage(h, model, at),
					// Escape is its keyboard path (#993).
					medium && model.over !== null
						? h.div.class(overlayStyles.scrim).on('click', WorkspaceMessage.ClosedOver())
						: null,
					toolbar,
					phone ? phoneSelection(h, model, at) : rightPanel(h, model, at),
					said,
					phone ? listSheet(h, model, at, 'pages') : null,
					phone ? listSheet(h, model, at, 'cast') : null,
					phone && comic.layout !== 'strip' ? detailsSheet(h, model, at, false) : null,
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
