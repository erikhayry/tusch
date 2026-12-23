// The whole comic on one canvas (#796, docs/canvas-editor/design.md, "Canvas"): the cover, then
// every page with its panels drawn in their layout, with their captions and speech in the
// comic's looks. A panel is a link to its address, so choosing one selects it as the storyboard
// does, and the address follows the selection. The pages sit in rows, the canvas moves and its
// layer zooms (#797).
import { Component, Mount } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { isPanelsComic } from '#lib/types/comic.ts';
import { DealPages } from '../opening';
import { DragCanvas, FitCanvas, LiftDragged } from './canvas-mounts';
import styles from './canvas.module.css';
import { type CanvasOptions, canvasOf } from './canvas/canvas-options';
import { coverColumn } from './canvas/cover-column';
import { pageItems, panelItems } from './canvas/pages';

export const canvasView = <M>(h: Html.H<M>, options: CanvasOptions<M>) => {
	const at = canvasOf(options);
	const { comic, fit, onFitted, zoom } = at;
	const { drag } = at.moves;
	const first = coverColumn(h, at);
	const pages = isPanelsComic(comic) ? panelItems(h, at) : pageItems(h, at);

	// As square as the pages make it, so fitting it to the window keeps them readable.
	const columns = Math.ceil(Math.sqrt(pages.length + (first === null ? 0 : 1)));
	return (
		h.div
			.class(styles.canvas)
			// A group, not a region: the selection's own region stays the first one in the main.
			.attrs({ role: 'group', 'aria-label': m.canvasLabel(), 'data-canvas': '' })
			// Only a press that hasn't become a drag yet hears its moves (REQ-713).
			.on('pointermove', ({ x, y }) =>
				drag !== null && !drag.moved ? at.moves.onMove(x, y) : undefined,
			)
			.onMount(DragCanvas())
			.children(
				h.div
					.class(styles.layer)
					.onMount(LiftDragged())
					.attrs({
						style: `--canvas-zoom: ${zoom / 100}; --canvas-columns: ${columns}`,
						...(isPanelsComic(comic) ? { 'data-panels': '' } : {}),
					})
					.children(
						first,
						...pages,
						// Opened from a tile in the Library, the cover and pages move into place (#832).
						// On a marker of its own: an element takes one mount, and the layer has one.
						h.span
							.key('deal')
							.class(styles.fitMarker)
							.onMount(DealPages().pipe(Mount.map(() => Component.noop))),
						fit === 0
							? null
							: h.span
									.key(`fit-${fit}`)
									.class(styles.fitMarker)
									.onMount(
										FitCanvas().pipe(
											Mount.map((percent) =>
												percent === null ? Component.noop : onFitted(percent),
											),
										),
									),
					),
			)
	);
};
