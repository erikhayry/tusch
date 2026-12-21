// The whole comic on one canvas (#796, docs/canvas-editor/design.md, "Canvas"): the cover, then
// every page with its panels drawn in their layout, with their captions and speech in the
// comic's looks. A panel is a link to its address, so choosing one selects it as the storyboard
// does, and the address follows the selection. The pages sit in rows, the canvas moves and its
// layer zooms (#797).
import { Component, Mount } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, Panel, ResponsivePanelImage } from '#lib/types/comic.ts';
import { boxLookOf } from '../box-looks/box-looks';
import { isTallCell } from '../reader/reading-order';
import { StoredImage } from '../stored-image/stored-image';
import { LAYOUT_NAMES } from './page-layouts';
import { hrefOf, type Selection } from './selection';
import { DragCanvas, FitCanvas, NearOnCanvas, RevealOnCanvas } from './canvas-mounts';
import styles from './canvas.module.css';

/** The picture a cell shows: the variant its shape needs, as the Reader picks it. */
const variantOf = (image: ResponsivePanelImage | undefined, tall: boolean) =>
	tall ? (image?.portrait ?? image?.landscape) : (image?.landscape ?? image?.portrait);

export const canvasView = <M>(
	h: Html.H<M>,
	{
		comic,
		selection,
		revealPage,
		zoom,
		fit,
		onFitted,
		near,
		onNear,
	}: {
		readonly comic: Comic;
		readonly selection: Selection;
		readonly revealPage: number | null;
		/** The zoom, in percent. */
		readonly zoom: number;
		/** How many times the percentage was pressed: each press measures the comic anew. */
		readonly fit: number;
		readonly onFitted: (zoom: number) => M;
		/** The pages that came near the view, whose pictures are drawn. */
		readonly near: ReadonlyArray<number>;
		readonly onNear: (page: number) => M;
	},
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

	/** A picture, once its page is near the view; until then its empty frame. */
	const picture = (image: ResponsivePanelImage | undefined, tall: boolean, shown = true) => {
		const variant = shown ? variantOf(image, tall) : undefined;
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
	const panelCell = (panelId: string, tall: boolean, shown: boolean) => {
		const found = numbers.get(panelId);
		if (found === undefined) {
			return null;
		}
		const selected = panelId === selectedId;
		const link = h.a
			// Keyed by whether it is selected, and the zoom, so it is brought into view each time it
			// is chosen and each time the zoom changes (#797).
			.key(`${panelId}-${selected ? `selected-${zoom}` : 'idle'}`)
			.class(styles.panel)
			.attrs({
				href: hrefOf(comic.id, { _tag: 'Panel', panelId }),
				...(selected ? { 'aria-current': 'true' } : {}),
			})
			// Named by its own text, so its name and what it shows don't disagree: the boxes are
			// hidden from screen readers, and the name is in the link, unseen.
			.children(
				h.span.class(styles.visuallyHidden).children(m.panelNumber({ number: found.index + 1 })),
				picture(found.panel.image, tall, shown),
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

	// The panels out of the comic, in one area under the cover, by title and with no number:
	// readers never see them (#798, Decision 2).
	const outIds = pagesOf(comic).flatMap(({ side }) => side);
	const outPanel = (panelId: string) => {
		const panel = numbers.get(panelId)?.panel;
		if (panel === undefined) {
			return null;
		}
		const selected = panelId === selectedId;
		const name =
			panel.editorialTitle.trim() ||
			panel.captions[0]?.trim() ||
			panel.dialogue[0]?.text.trim() ||
			m.notInComic();
		const link = h.a
			.key(`${panelId}-${selected ? `selected-${zoom}` : 'idle'}`)
			.class(styles.outPanel)
			.attrs({
				href: hrefOf(comic.id, { _tag: 'Panel', panelId }),
				...(selected ? { 'aria-current': 'true' } : {}),
			})
			.children(name);
		return h.li.key(panelId).children(selected ? link.onMount(RevealOnCanvas()) : link);
	};
	const outArea =
		outIds.length === 0
			? null
			: h.div
					.class(styles.outArea)
					.attrs({ role: 'group', 'aria-label': m.notInComic() })
					.children(
						h.p.class(styles.outHeading).attr('aria-hidden', 'true').children(m.notInComic()),
						h.ul.class(styles.outList).children(outIds.map(outPanel)),
					);
	const first =
		cover === null && outArea === null
			? null
			: h.div.class(styles.coverColumn).children(cover, outArea);

	const pages = pagesOf(comic).map((page, at) => {
		const number = at + 1;
		const shown = near.includes(number);
		const pageSelected = selection._tag === 'Page' && selection.page === number;
		const label = m.pageLabel({ number, layout: LAYOUT_NAMES[page.layout]() });
		const frame = h.div
			.key(`page-${number}`)
			.class(styles.page)
			.attrs({ role: 'group', 'aria-label': label, 'data-page': String(number) })
			.children(
				// The page's own address opens the canvas there (#796, Decision 5).
				// Its label selects the page, whose layout the right panel then shows (#798).
				h.a
					.class(styles.pageLabel)
					.attrs({
						href: hrefOf(comic.id, { _tag: 'Page', page: number }),
						...(pageSelected ? { 'aria-current': 'true' } : {}),
					})
					.children(label),
				(shown
					? h.ol.class(styles.grid)
					: // A page not yet near the view says when it comes near, then draws its pictures.
						h.ol.class(styles.grid).onMount(NearOnCanvas().pipe(Mount.map(() => onNear(number))))
				)
					.attr('data-layout', page.layout)
					.children(
						page.slots.map((panelId, slot) =>
							h.li
								.key(panelId ?? `empty-${slot}`)
								.class(styles.cell)
								.children(
									panelId === null
										? h.span.class(styles.emptySlot).children(m.emptySlot())
										: panelCell(panelId, isTallCell(page.layout, slot), shown),
								),
						),
					),
			);
		return revealPage === number ? frame.onMount(RevealOnCanvas()) : frame;
	});

	// As square as the pages make it, so fitting it to the window keeps them readable.
	const columns = Math.ceil(Math.sqrt(pages.length + (first === null ? 0 : 1)));
	return (
		h.div
			.class(styles.canvas)
			// A group, not a region: the selection's own region stays the first one in the main.
			.attrs({ role: 'group', 'aria-label': m.canvasLabel() })
			.onMount(DragCanvas())
			.children(
				h.div
					.class(styles.layer)
					.attr('style', `--canvas-zoom: ${zoom / 100}; --canvas-columns: ${columns}`)
					.children(
						first,
						...pages,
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
