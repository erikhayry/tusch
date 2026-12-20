// The whole comic on one canvas (#796, docs/canvas-editor/design.md, "Canvas"): the cover, then
// every page with its panels drawn in their layout, with their captions and speech in the
// comic's looks. A panel is a link to its address, so choosing one selects it as the storyboard
// does, and the address follows the selection. Moving and zooming come with #797.
import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import type { Comic, Panel, ResponsivePanelImage } from '#lib/types/comic.ts';
import { boxLookOf } from '../box-looks/box-looks';
import { isTallCell } from '../reader/reading-order';
import { StoredImage } from '../stored-image/stored-image';
import { LAYOUT_NAMES } from './page-layouts';
import { hrefOf, type Selection } from './selection';
import styles from './canvas.module.css';

/** The nearest box around `node` that scrolls: the canvas's own, or else the page. */
const scrollBoxOf = (node: HTMLElement): HTMLElement => {
	for (let box = node.parentElement; box !== null; box = box.parentElement) {
		const { overflowY } = getComputedStyle(box);
		if (box.scrollHeight > box.clientHeight && (overflowY === 'auto' || overflowY === 'scroll')) {
			return box;
		}
	}
	return document.scrollingElement instanceof HTMLElement
		? document.scrollingElement
		: document.documentElement;
};

/**
 * Brings the selected panel, or the page an address names, into view as it is drawn. It sets
 * the scroll box's offset and leaves focus alone: `scrollIntoView` would also move where the
 * browser starts Tab from.
 */
export const RevealOnCanvas = Mount.make('RevealOnCanvas', {}, (node: HTMLElement) =>
	// After the next frame, once the canvas is laid out.
	Effect.callback<void>((resume) => {
		const frame = requestAnimationFrame(() => resume(Effect.void));
		return Effect.sync(() => cancelAnimationFrame(frame));
	}).pipe(
		Effect.map(() => {
			const box = scrollBoxOf(node);
			const shown = box === document.scrollingElement ? null : box.getBoundingClientRect();
			const top = shown?.top ?? 0;
			const bottom = shown?.bottom ?? window.innerHeight;
			const own = node.getBoundingClientRect();
			if (own.top < top || own.bottom > bottom) {
				box.scrollTop += own.top - top;
			}
			return Component.noop;
		}),
	),
);

/** The picture a cell shows: the variant its shape needs, as the Reader picks it. */
const variantOf = (image: ResponsivePanelImage | undefined, tall: boolean) =>
	tall ? (image?.portrait ?? image?.landscape) : (image?.landscape ?? image?.portrait);

export const canvasView = <M>(
	h: Html.H<M>,
	{
		comic,
		selection,
		revealPage,
	}: { readonly comic: Comic; readonly selection: Selection; readonly revealPage: number | null },
) => {
	const looks = { caption: boxLookOf(comic, 'caption'), speech: boxLookOf(comic, 'speech') };
	const numbers = new Map(comic.panels.map((panel, index) => [panel.id, { panel, index }]));
	const selectedId = selection._tag === 'Panel' ? selection.panelId : null;

	const styled = <B extends { readonly attr: (name: 'style', value: string) => B }>(
		box: B,
		style: string | null,
	) => (style === null ? box : box.attr('style', style));

	/** Captions over the top, speech over the bottom, as the Reader draws them. */
	const boxes = (panel: Panel) =>
		h.div
			.class(styles.boxes)
			.attr('aria-hidden', 'true')
			.children(
				...panel.captions.map((caption, index) =>
					styled(
						h.span.key(`caption-${index}`).class(...looks.caption.classes),
						looks.caption.style,
					).children(caption),
				),
				h.span.class(styles.spacer),
				...panel.dialogue.map(({ text }, index) =>
					styled(
						h.span.key(`line-${index}`).class(...looks.speech.classes),
						looks.speech.style,
					).children(text),
				),
			);

	const picture = (image: ResponsivePanelImage | undefined, tall: boolean) => {
		const variant = variantOf(image, tall);
		// Only the pictures near the view load, so a long comic opens fast (REQ-039).
		return variant === undefined
			? h.span.class(styles.emptyFrame).attr('aria-hidden', 'true')
			: StoredImage(h, {
					key: variant.src,
					props: {
						src: variant.src,
						alt: '',
						width: variant.width,
						height: variant.height,
						lazy: true,
					},
				});
	};

	/** A panel: a link that selects it, outlined while it is selected. */
	const panelCell = (panelId: string, tall: boolean) => {
		const found = numbers.get(panelId);
		if (found === undefined) {
			return null;
		}
		const selected = panelId === selectedId;
		const link = h.a
			// Keyed by whether it is selected, so it is brought into view each time it is chosen.
			.key(`${panelId}-${selected ? 'selected' : 'idle'}`)
			.class(styles.panel)
			.attrs({
				href: hrefOf(comic.id, { _tag: 'Panel', panelId }),
				...(selected ? { 'aria-current': 'true' } : {}),
			})
			// Named by its own text, so its name and what it shows don't disagree: the boxes are
			// hidden from screen readers, and the name is in the link, unseen.
			.children(
				h.span.class(styles.visuallyHidden).children(m.panelNumber({ number: found.index + 1 })),
				picture(found.panel.image, tall),
				boxes(found.panel),
			);
		return selected ? link.onMount(RevealOnCanvas()) : link;
	};

	const cover =
		comic.layout === 'strip'
			? null
			: h.a
					.key(`cover-${selection._tag === 'Cover' ? 'selected' : 'idle'}`)
					.class(styles.panel, styles.cover)
					.attrs({
						href: hrefOf(comic.id, { _tag: 'Cover' }),
						...(selection._tag === 'Cover' ? { 'aria-current': 'true' } : {}),
					})
					.children(
						h.span.class(styles.visuallyHidden).children(m.cover()),
						picture(comic.cover, true),
					);

	const pages = pagesOf(comic).map((page, at) => {
		const number = at + 1;
		const label = m.pageLabel({ number, layout: LAYOUT_NAMES[page.layout]() });
		const frame = h.div
			.key(`page-${number}`)
			.class(styles.page)
			.attrs({ role: 'group', 'aria-label': label, 'data-page': String(number) })
			.children(
				// The page's own address opens the canvas there (#796, Decision 5).
				h.a
					.class(styles.pageLabel)
					.attr(
						'href',
						AppRoute.Page.href({ params: { comicId: comic.id, page: number }, search: {} }),
					)
					.children(label),
				h.ol
					.class(styles.grid)
					.attr('data-layout', page.layout)
					.children(
						page.slots.map((panelId, slot) =>
							h.li
								.key(panelId ?? `empty-${slot}`)
								.class(styles.cell)
								.children(
									panelId === null
										? h.span.class(styles.emptySlot).children(m.emptySlot())
										: panelCell(panelId, isTallCell(page.layout, slot)),
								),
						),
					),
			);
		return revealPage === number ? frame.onMount(RevealOnCanvas()) : frame;
	});

	return (
		h.div
			.class(styles.canvas)
			// A group, not a region: the selection's own region stays the first one in the main.
			.attrs({ role: 'group', 'aria-label': m.canvasLabel() })
			.children(cover, ...pages)
	);
};
