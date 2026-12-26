import type { Html } from 'effect/ui/html';
import type { IconNode } from 'lucide';
import styles from './icon.module.css';

/** One shape of a Lucide icon, with its attributes as strings. */
const shape = <M>(h: Html.H<M>, [tag, attrs]: IconNode[number]) => {
	const values: Record<string, string> = {};
	for (const [name, value] of Object.entries(attrs)) {
		if (value !== undefined) {
			values[name] = typeof value === 'number' ? value.toString() : value;
		}
	}
	switch (tag) {
		case 'path':
			return h.path.attrs(values);
		case 'circle':
			return h.circle.attrs(values);
		case 'ellipse':
			return h.ellipse.attrs(values);
		case 'rect':
			return h.rect.attrs(values);
		case 'line':
			return h.line.attrs(values);
		case 'polyline':
			return h.polyline.attrs(values);
		default:
			return h.polygon.attrs(values);
	}
};

/**
 * A Lucide line icon (docs/canvas-editor/design.md, "Look"): 16 px with a 2 px stroke, in the
 * text's colour, and skipped by a screen reader, since the control or heading beside it names it.
 */
export const icon = <M>(h: Html.H<M>, node: IconNode) =>
	h.svg
		.class(styles.icon)
		.attrs({
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			'stroke-width': '2',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round',
			'aria-hidden': 'true',
		})
		.children(...node.map((part) => shape(h, part)));
