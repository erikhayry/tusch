// Where a dragged panel can go, and what its landing shows (#799, #829).
import type { Html } from 'effect/ui/html';
import { type PanelPlace, samePlace } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { snap } from '../drawing-effect';
import styles from './places.module.css';
import type { Canvas } from './canvas-options';

// A drag over a slot or "Not in comic" outlines it and says "Drop here"; the handlers send
// only once a press has become a drag, so hovering stays out of the log (REQ-713).
const isOver = <M>(at: Canvas<M>, place: PanelPlace) => {
	const { drag } = at.moves;
	return drag?.over !== null && drag?.over !== undefined && samePlace(drag.over, place);
};
export const dropAttrs = <M>(at: Canvas<M>, place: PanelPlace) =>
	isOver(at, place) ? { 'data-drop-target': '' } : {};
export const entered = <M>(at: Canvas<M>, place: PanelPlace) =>
	at.moves.drag?.moved ? at.moves.onEnter(place) : undefined;
export const left = <M>(at: Canvas<M>, place: PanelPlace) =>
	at.moves.drag?.moved ? at.moves.onLeave(place) : undefined;
/** A dragged panel is loose: it follows the pointer, and waits unseen while its drop is written (#829). */
export const loose = <M>(at: Canvas<M>, panelId: string) => {
	const { drag } = at.moves;
	return {
		'data-dragged': drag?.moved && drag.panelId === panelId ? '' : undefined,
		'data-landing': at.moves.landing === panelId ? '' : undefined,
	};
};
/**
 * The landing is its slot's, not the panel's own frame: the frame is drawn again as the panel
 * is selected, and would land twice.
 */
export const landed = <M>(at: Canvas<M>, panelId: string | null) => ({
	'data-snapped': panelId !== null && at.moves.snapped === panelId ? '' : undefined,
});

/** What a slot says as a panel lands in it. */
export const snapOf = <M>(h: Html.H<M>, at: Canvas<M>, panelId: string | null) =>
	panelId !== null && at.moves.snapped === panelId ? snap(h) : null;

/** What a place says while a panel is dragged over it. */
export const dropLabel = <M>(h: Html.H<M>, at: Canvas<M>, place: PanelPlace) =>
	isOver(at, place) ? h.span.class(styles.dropHere).children(m.dropHere()) : null;
