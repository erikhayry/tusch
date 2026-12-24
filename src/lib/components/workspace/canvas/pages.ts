// The pages with their panels, or a Panels comic's panels in order (#896).
import { Mount } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { SlidersHorizontal } from 'lucide';
import { isInComic, pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import { type PanelPlace, samePlace } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { icon } from '../../icon/icon';
import { isTallCell } from '../../reader/reading-order';
import { LAYOUT_NAMES } from '../page-layouts';
import { canvasPageId, canvasPanelId, hrefOf } from '../selection';
import { canvasPageRef } from '../canvas-refs';
import { NearOnView, RevealOnCanvas } from '../canvas-mounts';
import { pickMenu } from '../move-menu';
import styles from '../canvas.module.css';
import placeStyles from './places.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import type { Canvas } from './canvas-options';
import { dropAttrs, dropLabel, entered, landed, left } from './drag';
import { panelCell, word } from './panel-cell';

/** An empty slot and its two ways to fill it (#799): a new panel written for it, or a panel
 * moved into it, numbered if it is in the comic and named by its title if not. */
const emptySlot = <M>(
	h: Html.H<M>,
	at: Canvas<M>,
	place: PanelPlace & { readonly slot: number },
) => {
	const { comic, moves, numbers } = at;

	const others = comic.panels.flatMap((panel) => {
		const found = numbers.get(panel.id);
		return found === undefined
			? []
			: [
					{
						value: panel.id,
						label: isInComic(comic, panel.id)
							? m.panelNumber({ number: found.index + 1 })
							: panel.editorialTitle.trim() || m.notInComic(),
					},
				];
	});
	const open = moves.moveHere !== null && samePlace(moves.moveHere, place);
	const selected = moves.selectedSlot !== null && samePlace(moves.selectedSlot, place);
	return h.div.class(placeStyles.emptySlot).children(
		h.span.children(m.emptySlot()),
		h.button
			.class(kit.button)
			.attrs({
				type: 'button',
				'aria-label': m.selectEmptySlot({ slot: place.slot + 1 }),
				'aria-pressed': selected ? 'true' : 'false',
			})
			.on('click', moves.onSelectSlot(place))
			.children(m.selectSlot()),
		others.length === 0
			? null
			: pickMenu(h, {
					key: `move-here-${place.page}-${place.slot}`,
					label: m.movePanelHereSlot({ slot: place.slot + 1 }),
					text: m.movePanelHere(),
					open,
					// Only the open menu lists the panels.
					items: open ? others : [],
					classes: {
						root: placeStyles.moveMenu,
						trigger: kit.button,
						positioner: placeStyles.movePositioner,
						popup: surface.popup,
						item: kit.item,
					},
					onOpen: () => moves.onOpenMoveHere(place),
					onClose: () => moves.onCloseMoveHere(),
					onPick: (panelId) => moves.onMoveHere(place, panelId),
				}),
	);
};

/** A Panels comic shows no pages (#896): each panel in reading order, with its number, in rows.
 * Its slot is still where a drop puts another panel, which the workspace makes a move in the
 * order. A panel's pictures are drawn once its page comes near the view, as a page's are. */
export const panelItems = <M>(h: Html.H<M>, at: Canvas<M>) => {
	const { comic, near, numbers, onNear } = at;
	return pagesOf(comic).flatMap((page, index) =>
		page.slots.flatMap((panelId, slot) => {
			const found = panelId === null ? undefined : numbers.get(panelId);
			if (panelId === null || found === undefined) {
				return [];
			}
			const number = index + 1;
			const place = { page: index, slot };
			const cell = h.div
				.class(styles.cell, styles.panelCell, near.includes(number) ? '' : styles.waiting)
				.attrs({ ...dropAttrs(at, place), ...landed(at, panelId) })
				.on('pointerenter', () => entered(at, place))
				.on('pointerleave', () => left(at, place))
				.children(
					panelCell(h, at, panelId, true, near.includes(number)),
					dropLabel(h, at, place),
					word(h, at, panelId, true),
				);
			return [
				h.div
					.key(`panel-${panelId}`)
					.class(styles.page)
					.attrs({ id: canvasPanelId(panelId), 'data-page': String(number) })
					.children(
						h.span
							.class(styles.pageLabel)
							.attr('aria-hidden', 'true')
							.children(m.panelNumber({ number: found.index + 1 })),
						near.includes(number)
							? cell
							: cell.onMount(NearOnView({ margin: '25%' }).pipe(Mount.map(() => onNear(number)))),
					),
			];
		}),
	);
};

/** The pages, each with its panels in their layout. */
export const pageItems = <M>(h: Html.H<M>, at: Canvas<M>) => {
	const { comic, near, onNear, revealPage, selection } = at;
	return pagesOf(comic).map((page, index) => {
		const number = index + 1;
		const shown = near.includes(number);
		const pageSelected = selection._tag === 'Page' && selection.page === number;
		const label = m.pageLabel({ number, layout: LAYOUT_NAMES[page.layout]() });
		const frame = h.div
			.key(`page-${number}`)
			.class(styles.page)
			.attrs({
				id: canvasPageId(number),
				role: 'group',
				'aria-label': label,
				'data-page': String(number),
			})
			.children(
				// The page's own address opens the canvas there (#796, Decision 5). Its settings
				// button, beside its label, selects the page and opens its settings (#890); the
				// frame is named by the label, so the text itself is not read twice.
				h.div.class(styles.pageHead).children(
					h.span.class(styles.pageLabel).attr('aria-hidden', 'true').children(label),
					h.a
						.class(styles.pageSettings)
						.ref(canvasPageRef(number))
						.attrs({
							href: hrefOf(comic.id, { _tag: 'Page', page: number }),
							'aria-label': m.pageSettings({ number }),
							...(pageSelected ? { 'aria-current': 'true' } : {}),
						})
						.children(icon(h, SlidersHorizontal)),
				),
				(shown
					? h.ol.class(styles.grid)
					: // A page not yet near the view says when it comes near, then draws its pictures.
						h.ol
							.class(styles.grid)
							.onMount(NearOnView({ margin: '25%' }).pipe(Mount.map(() => onNear(number))))
				)
					.attr('data-layout', page.layout)
					.children(
						page.slots.map((panelId, slot) => {
							const place = { page: index, slot };
							return h.li
								.key(panelId ?? `empty-${slot}`)
								.class(styles.cell, shown ? '' : styles.waiting)
								.attrs({ ...dropAttrs(at, place), ...landed(at, panelId) })
								.on('pointerenter', () => entered(at, place))
								.on('pointerleave', () => left(at, place))
								.children(
									panelId === null
										? emptySlot(h, at, place)
										: panelCell(h, at, panelId, isTallCell(page.layout, slot), shown),
									dropLabel(h, at, place),
									word(h, at, panelId, isTallCell(page.layout, slot)),
								);
						}),
					),
			);
		return revealPage === number ? frame.onMount(RevealOnCanvas()) : frame;
	});
};
