// Moving a panel by dragging or from a menu (#799).
import { Command, Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { type PanelMove, samePlace } from '#lib/features/pages/contracts/pages.ts';
import { moveFrom, moveOf } from '../move-menu';
import { selectionKey } from '../selection';
import { canvasPanelRef } from '../canvas-refs';
import { WorkspaceMessage } from './messages';
import { REDRAWN } from './panel-updates';
import { WorkspaceDef } from './model';
import { selectedSlot } from './canvas-stage';

/** How far a press on a canvas panel travels before it is a drag, as in the storyboard. */
const DRAG_THRESHOLD = 6;

/** How long a landed panel says "SNAP!" (#829): as long as its mark takes to fade. */
export const SNAP_SHOWN = '700 millis';

/** Moves a panel from the canvas, one write, then focus follows it there (#799). */
const moveOnCanvas = (comicId: string, panelId: string, move: PanelMove) =>
	MovePanel.make({ comicId, panelId, move }).pipe(
		Command.match({
			onSuccess: () => WorkspaceMessage.MovedOnCanvas({ panelId }),
			onFailure: () => WorkspaceMessage.FailedMoveOnCanvas(),
		}),
		Command.afterRefetch(REDRAWN),
	);

/** Moving a panel: dragging it on the canvas, and the Move menus (#799). */
export const moveUpdates = {
	// The press waits for the pointer to move: a click on the panel stays a click (#799).
	PressedCanvasPanel: WorkspaceDef.update('PressedCanvasPanel', ($, { panelId, x, y }) =>
		$.model.wide && !$.model.moving
			? $.evolve({ drag: () => ({ panelId, x, y, moved: false, over: null }) })
			: $.model,
	),
	MovedCanvasPointer: WorkspaceDef.update('MovedCanvasPointer', ($, { x, y }) => {
		const { drag } = $.model;
		return drag === null || Math.hypot(x - drag.x, y - drag.y) < DRAG_THRESHOLD
			? $.model
			: $.evolve({ drag: (current) => current && { ...current, moved: true } });
	}),
	// The panel's own place is no drop target: moving it there changes nothing.
	EnteredCanvasPlace: WorkspaceDef.update('EnteredCanvasPlace', ($, { place }) => {
		const { drag } = $.model;
		if (drag === null || !drag.moved) {
			return $.model;
		}
		const to = moveOf($.props.comic, drag.panelId, place, true);
		return $.evolve({
			drag: (current) => current && { ...current, over: to === undefined ? null : place },
		});
	}),
	LeftCanvasPlace: WorkspaceDef.update('LeftCanvasPlace', ($, { place }) => {
		const over = $.model.drag?.over;
		return over === null || over === undefined || !samePlace(over, place)
			? $.model
			: $.evolve({ drag: (current) => current && { ...current, over: null } });
	}),
	// A drop outside every slot (or a press that never moved) changes nothing (REQ-713-6).
	ReleasedCanvasPointer: WorkspaceDef.update('ReleasedCanvasPointer', ($) => {
		const { drag } = $.model;
		const ended = $.evolve({ drag: () => null });
		const to = drag?.over ? moveOf($.props.comic, drag.panelId, drag.over, true) : undefined;
		return drag === null || to === undefined || $.model.moving
			? ended
			: ended
					// The place is saved at the drop; the landing only follows it (#829).
					.evolve({ moving: true, moveFailed: false, landing: () => drag.panelId })
					.run(moveOnCanvas($.props.comic.id, drag.panelId, to));
	}),
	CancelledCanvasPointer: WorkspaceDef.update('CancelledCanvasPointer', ($) =>
		$.evolve({ drag: () => null }),
	),
	// Pressing the selected slot again unselects it.
	PressedSlot: WorkspaceDef.update('PressedSlot', ($, { place }) => {
		const current = selectedSlot($.model, $.props.selection);
		const same = current !== null && current.page === place.page && current.slot === place.slot;
		return $.evolve({
			slot: () => (same ? null : { place, under: selectionKey($.props.selection) }),
		});
	}),
	OpenedMove: WorkspaceDef.update('OpenedMove', ($) => $.evolve({ moveOpen: true })),
	ClosedMove: WorkspaceDef.update('ClosedMove', ($) => $.evolve({ moveOpen: false })),
	// The keyboard path for dragging a panel on the canvas, as in the Pages list (REQ-594-4).
	PickedMove: WorkspaceDef.update('PickedMove', ($, { panelId, value }) => {
		const closed = $.evolve({ moveOpen: false });
		const to = moveFrom(value);
		return to === undefined || $.model.moving
			? closed
			: closed
					.evolve({ moving: true, moveFailed: false })
					.run(moveOnCanvas($.props.comic.id, panelId, to));
	}),
	OpenedMoveHere: WorkspaceDef.update('OpenedMoveHere', ($, { place }) =>
		$.evolve({ moveHere: () => place }),
	),
	ClosedMoveHere: WorkspaceDef.update('ClosedMoveHere', ($) => $.evolve({ moveHere: () => null })),
	PickedMoveHere: WorkspaceDef.update('PickedMoveHere', ($, { place, panelId }) => {
		const closed = $.evolve({ moveHere: () => null });
		return $.model.moving
			? closed
			: closed
					.evolve({ moving: true, moveFailed: false })
					.run(moveOnCanvas($.props.comic.id, panelId, { _tag: 'Place', to: place }));
	}),
	// Focus follows the moved panel to its place on the canvas.
	MovedOnCanvas: WorkspaceDef.update('MovedOnCanvas', ($, { panelId }) =>
		$.evolve({ moving: false, landing: () => null, snapped: () => panelId }).run(
			HtmlCommand.focus(canvasPanelRef(panelId), () => Component.noop),
		),
	),
	SnapFaded: WorkspaceDef.update('SnapFaded', ($) => $.evolve({ snapped: () => null })),
	FailedMoveOnCanvas: WorkspaceDef.update('FailedMoveOnCanvas', ($) =>
		$.evolve({ moving: false, moveFailed: true, landing: () => null }),
	),
};
