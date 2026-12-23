// The way from the Library into the editor (#832): the cover moves from its tile to its place on
// the canvas, and the pages in view slide out from under it. Both ends are in the browser only.
// The Library leaves where the cover was on the document element, and the canvas reads it once:
// an address opened from a link, after a reload or too long after the press finds nothing there,
// and the editor is simply shown. Nothing waits for the motion, so everything works at once.
import { Effect, Stream } from 'effect';
import { Mount } from 'effect/ui';

/** Marks a tile's cover, the canvas's cover and the link that opens the comic in the editor. */
export const OPENING = { cover: 'data-cover', opens: 'data-opens' } as const;

const FROM = 'openingFrom';

/** The whole of it ends within a second: the last page starts after `latest` at most. */
const MOTION = {
	fresh: 1500,
	cover: 420,
	page: 380,
	between: 60,
	latest: 480,
	easing: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

/** On the Library's list: a plain press on a tile's Edit notes where its cover is. */
export const NoteOpening = Mount.makeStream('NoteOpening', {}, (node: HTMLElement) =>
	Stream.callback<never>(() =>
		Effect.acquireRelease(
			Effect.sync(() => {
				const click = (event: MouseEvent) => {
					// A press that opens another tab or window leaves this page as it is.
					if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) {
						return;
					}
					const link =
						event.target instanceof Element ? event.target.closest(`[${OPENING.opens}]`) : null;
					const cover = link?.closest('li')?.querySelector(`[${OPENING.cover}]`);
					if (!cover) {
						return;
					}
					const { left, top, width, height } = cover.getBoundingClientRect();
					document.documentElement.dataset[FROM] = [
						left,
						top,
						width,
						height,
						performance.now(),
					].join(' ');
				};
				// Before the router takes the press and the Library goes.
				node.addEventListener('click', click, true);
				return () => node.removeEventListener('click', click, true);
			}),
			(remove) => Effect.sync(remove),
		),
	),
);

/** Where the cover was, if a tile was pressed just now. Read once. */
const takeFrom = () => {
	const noted = document.documentElement.dataset[FROM];
	delete document.documentElement.dataset[FROM];
	const [left, top, width, height, at] = (noted ?? '').split(' ').map(Number);
	if (
		left === undefined ||
		top === undefined ||
		!width ||
		!height ||
		at === undefined ||
		performance.now() - at > MOTION.fresh
	) {
		return null;
	}
	return { left, top, width, height };
};

const nextFrame = Effect.callback<void>((resume) => {
	const frame = requestAnimationFrame(() => resume(Effect.void));
	return Effect.sync(() => cancelAnimationFrame(frame));
});

const inView = (box: DOMRect) =>
	box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;

/**
 * On a marker inside the canvas's layer: moves the cover in from where its tile was and deals out the pages in
 * view, each a little after the one before. A page out of view doesn't move, so a long comic
 * opens as fast as before. With reduced motion, or where an element can't be animated, nothing
 * moves.
 */
export const DealPages = Mount.make('DealPages', {}, (marker: HTMLElement) =>
	Effect.gen(function* () {
		const from = takeFrom();
		const node = marker.parentElement;
		if (
			from === null ||
			node === null ||
			matchMedia('(prefers-reduced-motion: reduce)').matches ||
			typeof node.animate !== 'function'
		) {
			return;
		}
		yield* nextFrame;
		const cover = node.querySelector<HTMLElement>(`[${OPENING.cover}]`);
		if (cover === null) {
			return;
		}
		// The layer is zoomed, and a length inside it is zoomed with it.
		const zoom = Number.parseFloat(getComputedStyle(node).zoom) || 1;
		const to = cover.getBoundingClientRect();
		if (to.width === 0 || to.height === 0) {
			return;
		}
		// Over the pages while they come out from under it.
		cover.style.zIndex = '1';
		const moved = cover.animate(
			[
				{
					transformOrigin: '0 0',
					transform: `translate(${(from.left - to.left) / zoom}px, ${(from.top - to.top) / zoom}px) scale(${from.width / to.width}, ${from.height / to.height})`,
				},
				{ transformOrigin: '0 0', transform: 'none' },
			],
			{ duration: MOTION.cover, easing: MOTION.easing },
		);
		const pages = [...node.querySelectorAll<HTMLElement>('[data-page]')]
			.map((page) => ({ page, box: page.getBoundingClientRect() }))
			.filter(({ box }) => inView(box));
		const dealt = pages.map(({ page, box }, index) =>
			page.animate(
				[
					{
						opacity: 0,
						transform: `translate(${(to.left - box.left) / zoom}px, ${(to.top - box.top) / zoom}px)`,
					},
					{ opacity: 1, transform: 'none' },
				],
				{
					duration: MOTION.page,
					delay: Math.min(index * MOTION.between, MOTION.latest),
					easing: MOTION.easing,
					fill: 'backwards',
				},
			),
		);
		const last = dealt.at(-1) ?? moved;
		last.addEventListener('finish', () => cover.style.removeProperty('z-index'), { once: true });
		last.addEventListener('cancel', () => cover.style.removeProperty('z-index'), { once: true });
	}),
);
