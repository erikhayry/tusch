// What focus goes to on the canvas: the canvas draws these, and the workspace moves focus.
import { Html } from 'effect/ui/html';
import type { PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';

/** The cover's link on the canvas, which focus goes back to from a phone's settings (#1109). */
export const CanvasCover = Html.ref('Canvas.cover', 'a');
/** A panel's link on the canvas, which focus follows after the panel moves (#799). */
export const canvasPanelRef = (panelId: string) => Html.ref(`Canvas.panel-${panelId}`, 'a');
/**
 * A page's settings button on the canvas, which focus goes to as it is chosen from a phone's
 * Pages (#810, #890).
 */
export const canvasPageRef = (page: number) => Html.ref(`Canvas.page-${page}`, 'a');

/** A box of the selected panel, a button that edits its text in place (#800, REQ-019). */
export const canvasBoxRef = (panelId: string, kind: PanelTextKind, index: number) =>
	Html.ref(`Canvas.box-${panelId}-${kind}-${index}`, 'button');
/** The field a box turns into while its text is edited. */
export const CanvasBoxField = Html.ref('Canvas.box-field', 'input');
