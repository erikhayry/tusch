// What the canvas does in the browser (#796, #797): bringing a panel or page into view, fitting
// the comic to the window, and moving it by dragging its empty space. The canvas is a scroll box
// whose layer is zoomed, so moving it is scrolling it: Tab, "bring into view" and lazy images
// all keep working at every zoom.
import { Effect, Schema, Stream } from 'effect';
import { Component, Mount, Router } from 'effect/ui';

/** After the next frame, once the canvas is laid out. */
const nextFrame = Effect.callback<void>((resume) => {
	const frame = requestAnimationFrame(() => resume(Effect.void));
	return Effect.sync(() => cancelAnimationFrame(frame));
});

/**
 * A modal sheet holds the page's scroll while it is open, and puts the position back as it
 * closes (#810): what a choice in a phone's Pages list brings into view waits for that.
 */
const scrollHeld = () =>
	[document.documentElement, document.body].some((element) => element.style.overflowY === 'hidden');

/** After the next frame once nothing holds the page's scroll, or after about half a second. */
const settled = Effect.gen(function* () {
	yield* nextFrame;
	for (let frames = 0; frames < 30 && scrollHeld(); frames++) {
		yield* nextFrame;
	}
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

/**
 * On a phone the page scrolls, and a sheet covers its lower part (#810): what is chosen comes
 * into view below the sticky title bar, in the screen's upper part.
 */
const PHONE_SHOWN = 0.4;

const headerHeight = () =>
	Number.parseFloat(
		getComputedStyle(document.documentElement).getPropertyValue('--header-height'),
	) || 0;

/** Where along one axis the box must scroll to show `[start, end]`, or null if it shows it. */
const offsetFor = (start: number, end: number, from: number, to: number, scrolled: number) =>
	start >= from && end <= to ? null : Math.max(0, scrolled + start - from - MARGIN);

/**
 * Brings the selected panel, or the page an address names, into view as it is drawn. It moves
 * the scroll box and leaves focus alone: `scrollIntoView` would also move where the browser
 * starts Tab from.
 */
/**
 * The part of the canvas's box not under a side panel open over it on a medium screen (#811):
 * what is selected comes into view beside it.
 */
const besideOverlays = (box: HTMLElement) => {
	const rect = box.getBoundingClientRect();
	let left = rect.left;
	let right = rect.right;
	for (const panel of document.querySelectorAll<HTMLElement>('[data-overlay]')) {
		const over = panel.getBoundingClientRect();
		if (panel.dataset.overlay === 'start') {
			left = Math.max(left, over.right);
		} else {
			right = Math.min(right, over.left);
		}
	}
	return { top: rect.top, bottom: rect.bottom, left, right: Math.max(left, right) };
};

/** Scrolls the box around `node` to show it, if it doesn't. */
const reveal = (node: HTMLElement) => {
	const box = scrollBoxOf(node);
	const page = box === document.scrollingElement;
	const shown = page
		? {
				top: headerHeight(),
				left: 0,
				bottom: Math.max(headerHeight() + MARGIN, innerHeight * PHONE_SHOWN),
				right: innerWidth,
			}
		: besideOverlays(box);
	const own = node.getBoundingClientRect();
	const top = offsetFor(own.top, own.bottom, shown.top, shown.bottom, box.scrollTop);
	const left = offsetFor(own.left, own.right, shown.left, shown.right, box.scrollLeft);
	if (top !== null || left !== null) {
		// On a phone it jumps: a sheet opening right after takes focus, which would stop a
		// glide of the page halfway (#810).
		box.scrollTo({
			top: top ?? box.scrollTop,
			left: left ?? box.scrollLeft,
			behavior: page ? 'instant' : behaviour(),
		});
	}
	return Component.noop;
};

/** Shows what is selected again, wherever the canvas was moved to since (#1004). */
export const revealSelected = () => {
	const selected = document.querySelector('[data-canvas] [aria-current="true"]');
	if (selected instanceof HTMLElement) {
		reveal(selected);
	}
};

/**
 * Ends once the navigation that brought the page here has settled. The router scrolls the page to
 * the top when a navigation settles, and `Router.settled` emits only after that, so a reveal
 * earlier than this is undone (#912). The stream replays the latest settle, which may be an older
 * location's, so this waits for the current one.
 */
const navigationSettled = Effect.gen(function* () {
	const router = yield* Router.Router;
	const seq = router.location().seq;
	yield* router.settled.pipe(
		Stream.filter((settled) => settled.location.seq === seq),
		Stream.take(1),
		Stream.runDrain,
	);
});

/**
 * Ends once nothing holds the page's scroll. The Kit releases its lock in one synchronous step
 * that also puts the scroll back, so once this ends the page is where the sheet left it. Waiting
 * on that change rather than a number of frames means a slow close (under load) isn't cut short
 * (#912).
 */
const released = Effect.suspend(() =>
	scrollHeld()
		? Effect.callback<void>((resume) => {
				const observer = new MutationObserver(() => {
					if (!scrollHeld()) {
						observer.disconnect();
						resume(Effect.void);
					}
				});
				for (const element of [document.documentElement, document.body]) {
					observer.observe(element, { attributes: true, attributeFilter: ['style'] });
				}
				return Effect.sync(() => observer.disconnect());
			})
		: Effect.void,
);

/**
 * Brings what is selected into view. On a phone the page is the scroll box: it moves once no
 * sheet holds the scroll, since a closing sheet puts back the position it held (#810). The
 * canvas's own box waits for its zoom first.
 */
export const RevealOnCanvas = Mount.make('RevealOnCanvas', {}, (node: HTMLElement) =>
	Effect.gen(function* () {
		if (scrollBoxOf(node) !== document.scrollingElement) {
			yield* settled;
			return reveal(node);
		}
		yield* navigationSettled;
		yield* released;
		return reveal(node);
	}),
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
 * Ends once a frame comes within `margin` of the view around it: a page of the canvas, or a
 * picture that waits for the view (#902). Its pictures load from then on, so a long comic loads
 * only what is near (REQ-039, #796). Native lazy loading reaches much further once the pages sit
 * in rows.
 */
export const NearOnView = Mount.make(
	'NearOnView',
	{ args: { margin: Schema.String } },
	(node: HTMLElement, { margin }) =>
		Effect.callback<void>((resume) => {
			const root = scrollBoxOf(node);
			const observer = new IntersectionObserver(
				(entries) => {
					if (entries.some(({ isIntersecting }) => isIntersecting)) {
						observer.disconnect();
						resume(Effect.void);
					}
				},
				{ root: root === document.scrollingElement ? null : root, rootMargin: margin },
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

/** How far a loose panel leans: degrees per pixel the hand moved sideways, and the most it leans. */
const TILT = { perPixel: 0.6, most: 8, restAfter: 160 };

/**
 * Lets the panel being dragged follow the pointer and lean with the hand's speed (#829). The
 * canvas marks it `data-dragged`; this writes where it is, in the layer's own pixels, as custom
 * properties its styles read, so no pointer move goes through the Model. With reduced motion it
 * follows without leaning. On release the properties go, and the styles put it back.
 */
export const LiftDragged = Mount.makeStream('LiftDragged', {}, (node: HTMLElement) =>
	Stream.callback<never>(() =>
		Effect.acquireRelease(
			Effect.sync(() => {
				let held: { panel: HTMLElement; x: number; y: number; last: number } | null = null;
				let rest: ReturnType<typeof setTimeout> | undefined;
				const still = matchMedia('(prefers-reduced-motion: reduce)');
				const letGo = () => {
					clearTimeout(rest);
					if (held !== null) {
						for (const name of ['--drag-x', '--drag-y', '--drag-tilt']) {
							held.panel.style.removeProperty(name);
						}
						held = null;
					}
				};
				const move = (event: PointerEvent) => {
					const panel = node.querySelector<HTMLElement>('[data-dragged]');
					if (panel === null) {
						letGo();
						return;
					}
					if (held === null || held.panel !== panel) {
						letGo();
						held = { panel, x: event.clientX, y: event.clientY, last: event.clientX };
					}
					// The layer is zoomed, and a length inside it is zoomed with it.
					const zoom = Number.parseFloat(getComputedStyle(node).zoom) || 1;
					panel.style.setProperty('--drag-x', `${(event.clientX - held.x) / zoom}px`);
					panel.style.setProperty('--drag-y', `${(event.clientY - held.y) / zoom}px`);
					if (!still.matches) {
						const lean = (event.clientX - held.last) * TILT.perPixel;
						const tilt = Math.max(-TILT.most, Math.min(TILT.most, lean));
						panel.style.setProperty('--drag-tilt', `${tilt}deg`);
						// A hand that stops lets the sheet hang straight.
						clearTimeout(rest);
						rest = setTimeout(() => panel.style.setProperty('--drag-tilt', '0deg'), TILT.restAfter);
					}
					held.last = event.clientX;
				};
				document.addEventListener('pointermove', move);
				document.addEventListener('pointerup', letGo);
				document.addEventListener('pointercancel', letGo);
				return () => {
					letGo();
					document.removeEventListener('pointermove', move);
					document.removeEventListener('pointerup', letGo);
					document.removeEventListener('pointercancel', letGo);
				};
			}),
			(stop) => Effect.sync(stop),
		),
	),
);
