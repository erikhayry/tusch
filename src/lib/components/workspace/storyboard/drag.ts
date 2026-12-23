// Dragging a panel to a slot, or out of the comic (REQ-713).
import { Command } from 'effect/ui';
import { MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { type PanelPlace, samePlace } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { moveOf } from '../move-menu';
import rowsStyles from '../storyboard.module.css';
import { StoryboardDef, StoryboardMessage, type StoryboardModel } from './model';
import { REDRAWN, focusOn, thumbRef } from './focus';
import { pageEnds } from './page-updates';

/** How far a press travels before it is a drag, in CSS pixels; short of it, a click (REQ-713). */
const DRAG_THRESHOLD = 6;

/**
 * A drag over a slot or the "Not in comic" area outlines it and says "Drop here" (REQ-713).
 * The handlers send only while a drag has moved, so hovering stays out of the log.
 */
const isOver = (model: StoryboardModel, place: PanelPlace) => {
	const over = model.drag?.over;
	return over !== null && over !== undefined && samePlace(over, place);
};
export const dropAttrs = (model: StoryboardModel, place: PanelPlace) =>
	isOver(model, place) ? { 'data-drop-target': '' } : {};
export const enteredPlace = (model: StoryboardModel, place: PanelPlace) =>
	model.drag?.moved ? StoryboardMessage.EnteredPlace({ place }) : undefined;
export const leftPlace = (model: StoryboardModel, place: PanelPlace) =>
	model.drag?.moved ? StoryboardMessage.LeftPlace({ place }) : undefined;

/** What a place says while a panel is dragged over it. */
export const dropLabel = StoryboardDef.fragment((h, model: StoryboardModel, place: PanelPlace) =>
	isOver(model, place) ? h.span.class(rowsStyles.dropHere).children(m.dropHere()) : null,
);

/** Dragging a panel to a slot, or out of the comic (REQ-713). */
export const dragUpdates = {
	// Focus follows the moved panel to its new place.
	Moved: StoryboardDef.update('Moved', ($, { panelId }) =>
		$.evolve({ pagesBusy: false }).run(focusOn(thumbRef(panelId))),
	),
	// The press waits for the pointer to move: a click on the thumbnail stays a click.
	PressedThumb: StoryboardDef.update('PressedThumb', ($, { panelId, x, y }) =>
		$.model.wide && !$.model.pagesBusy
			? $.evolve({ drag: () => ({ panelId, x, y, moved: false, over: null }) })
			: $.model,
	),
	MovedPointer: StoryboardDef.update('MovedPointer', ($, { x, y }) => {
		const { drag } = $.model;
		if (drag === null || Math.hypot(x - drag.x, y - drag.y) < DRAG_THRESHOLD) {
			return $.model;
		}
		return $.evolve({ drag: (current) => current && { ...current, moved: true } });
	}),
	// A slot or tray the panel is already in is no drop target: moving it there changes nothing.
	EnteredPlace: StoryboardDef.update('EnteredPlace', ($, { place }) => {
		const { drag } = $.model;
		if (drag === null || !drag.moved) {
			return $.model;
		}
		const over = moveOf($.props.comic, drag.panelId, place, true) === undefined ? null : place;
		return $.evolve({ drag: (current) => current && { ...current, over } });
	}),
	LeftPlace: StoryboardDef.update('LeftPlace', ($, { place }) => {
		const { drag } = $.model;
		if (drag === null || drag.over === null || !samePlace(drag.over, place)) {
			return $.model;
		}
		return $.evolve({ drag: (current) => current && { ...current, over: null } });
	}),
	// A drop outside every slot and tray (or a press that never moved) changes nothing. A drop
	// runs the same MovePanel as "Move to…", with the same guard (REQ-593-3).
	ReleasedPointer: StoryboardDef.update('ReleasedPointer', ($) => {
		const { drag } = $.model;
		const ended = $.evolve({ drag: () => null });
		const move = drag?.over ? moveOf($.props.comic, drag.panelId, drag.over, true) : undefined;
		if (drag === null || move === undefined || $.model.pagesBusy) {
			return ended;
		}
		return ended
			.evolve({ pagesBusy: true, pagesFailed: false })
			.run(
				MovePanel.make({ comicId: $.props.comic.id, panelId: drag.panelId, move }).pipe(
					pageEnds(drag.panelId),
					Command.afterRefetch(REDRAWN),
				),
			);
	}),
	CancelledPointer: StoryboardDef.update('CancelledPointer', ($) => $.evolve({ drag: () => null })),
};
