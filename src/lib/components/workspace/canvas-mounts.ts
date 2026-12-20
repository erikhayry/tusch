// What the canvas does in the browser (#796, #797): bringing a panel or page into view, fitting
// the comic to the window, and moving it by dragging its empty space. The canvas is a scroll box
// whose layer is zoomed, so moving it is scrolling it: Tab, "bring into view" and lazy images
// all keep working at every zoom.
import { Effect, Stream } from 'effect';
import { Component, Mount } from 'effect/ui';

/** After the next frame, once the canvas is laid out. */
const nextFrame = Effect.callback<void>((resume) => {
	const frame = requestAnimationFrame(() => resume(Effect.void));
	return Effect.sync(() => cancelAnimationFrame(frame));
});

const scrolls = (value: string) => value === 'auto' || value === 'scroll';

/** The nearest box around `node` that scrolls: the canvas's own, or else the page. */
const scrollBoxOf = (node: HTMLElement): HTMLElement => {
	for (let box = node.parentElement; box !== null; box = box.parentElement) {
		const { overflowX, overflowY } = getComputedStyle(box);
		if (scrolls(overflowX) || scrolls(overflowY)) {
			return box;
		}
	}
	return document.scrollingElement instanceof HTMLElement
		? document.scrollingElement
		: document.documentElement;
};

/** Reduced motion jumps; otherwise the canvas glides (docs/rules/styling.md, "Feedback"). */
const behaviour = (): ScrollBehavior =>
	matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

/**
 * Room left around what is brought into view, so a panel's page label and frame show with it
 * rather than its edge sitting on the canvas's.
 */
const MARGIN = 40;

/** Where along one axis the box must scroll to show `[start, end]`, or null if it shows it. */
const offsetFor = (start: number, end: number, from: number, to: number, scrolled: number) =>
	start >= from && end <= to ? null : Math.max(0, scrolled + start - from - MARGIN);

/**
 * Brings the selected panel, or the page an address names, into view as it is drawn. It moves
 * the scroll box and leaves focus alone: `scrollIntoView` would also move where the browser
 * starts Tab from.
 */
export const RevealOnCanvas = Mount.make('RevealOnCanvas', {}, (node: HTMLElement) =>
	nextFrame.pipe(
		Effect.map(() => {
			const box = scrollBoxOf(node);
			const page = box === document.scrollingElement;
			const shown = page
				? { top: 0, left: 0, bottom: innerHeight, right: innerWidth }
				: box.getBoundingClientRect();
			const own = node.getBoundingClientRect();
			const top = offsetFor(own.top, own.bottom, shown.top, shown.bottom, box.scrollTop);
			const left = offsetFor(own.left, own.right, shown.left, shown.right, box.scrollLeft);
			if (top !== null || left !== null) {
				box.scrollTo({
					top: top ?? box.scrollTop,
					left: left ?? box.scrollLeft,
					behavior: behaviour(),
				});
			}
			return Component.noop;
		}),
	),
);

/**
 * The zoom, in percent, at which the whole comic fits the canvas. It sits on a marker inside the
 * zoomed layer, so its parent is the layer and the layer's the canvas.
 */
export const FitCanvas = Mount.make('FitCanvas', {}, (node: HTMLElement) =>
	nextFrame.pipe(
		Effect.map(() => {
			const layer = node.parentElement;
			const canvas = layer?.parentElement;
			if (!layer || !canvas) {
				return null;
			}
			// The layer is drawn at its zoom: its drawn size over the zoom is its size at 100%.
			const zoom = Number(getComputedStyle(layer).zoom) || 1;
			const drawn = layer.getBoundingClientRect();
			const width = drawn.width / zoom;
			const height = drawn.height / zoom;
			if (width === 0 || height === 0) {
				return null;
			}
			const scale = Math.min(canvas.clientWidth / width, canvas.clientHeight / height);
			return Math.floor(scale * 100);
		}),
	),
);

/**
 * Ends once a page frame comes near the canvas's view: within a quarter of the view around it.
 * Its pictures load from then on, so a long comic loads only what is near (REQ-039, #796).
 * Native lazy loading reaches much further once the pages sit in rows.
 */
export const NearOnCanvas = Mount.make('NearOnCanvas', {}, (node: HTMLElement) =>
	Effect.callback<void>((resume) => {
		const root = scrollBoxOf(node);
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some(({ isIntersecting }) => isIntersecting)) {
					observer.disconnect();
					resume(Effect.void);
				}
			},
			{ root: root === document.scrollingElement ? null : root, rootMargin: '25%' },
		);
		observer.observe(node);
		return Effect.sync(() => observer.disconnect());
	}),
);

/** A press that starts on a link or button selects or acts; only the canvas's own space drags. */
const onEmptySpace = (event: PointerEvent) =>
	event.target instanceof Element && event.target.closest('a, button') === null;

/**
 * Drags the canvas by its empty space: a mouse or pen press moves it with the pointer. Touch
 * already scrolls it natively. Nothing is selected or moved, since links and buttons don't start
 * a drag (#797).
 */
export const DragCanvas = Mount.makeStream('DragCanvas', {}, (node: HTMLElement) =>
	Stream.callback<never>(() =>
		Effect.acquireRelease(
			Effect.sync(() => {
				let from: { x: number; y: number; left: number; top: number; id: number } | null = null;
				const down = (event: PointerEvent) => {
					if (event.button !== 0 || event.pointerType === 'touch' || !onEmptySpace(event)) {
						return;
					}
					from = {
						x: event.clientX,
						y: event.clientY,
						left: node.scrollLeft,
						top: node.scrollTop,
						id: event.pointerId,
					};
					node.setPointerCapture(event.pointerId);
					node.dataset['dragging'] = '';
					event.preventDefault();
				};
				const move = (event: PointerEvent) => {
					if (from === null || event.pointerId !== from.id) {
						return;
					}
					node.scrollLeft = from.left - (event.clientX - from.x);
					node.scrollTop = from.top - (event.clientY - from.y);
				};
				const up = (event: PointerEvent) => {
					if (from === null || event.pointerId !== from.id) {
						return;
					}
					from = null;
					delete node.dataset['dragging'];
					if (node.hasPointerCapture(event.pointerId)) {
						node.releasePointerCapture(event.pointerId);
					}
				};
				node.addEventListener('pointerdown', down);
				node.addEventListener('pointermove', move);
				node.addEventListener('pointerup', up);
				node.addEventListener('pointercancel', up);
				return () => {
					node.removeEventListener('pointerdown', down);
					node.removeEventListener('pointermove', move);
					node.removeEventListener('pointerup', up);
					node.removeEventListener('pointercancel', up);
				};
			}),
			(remove) => Effect.sync(remove),
		),
	),
);
