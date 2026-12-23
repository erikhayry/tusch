// The pages as a tree, a Panels comic's panels, and those not in the comic.
import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide';
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import type { ComicPage } from '#lib/types/comic.ts';
import { icon } from '../../icon/icon';
import { LAYOUT_NAMES, misfitNote } from '../page-layouts';
import rowsStyles from '../storyboard.module.css';
import { StoryboardDef, StoryboardMessage, type StoryboardModel } from './model';
import { type Panels, panelView, placeRow } from './panel-row';
import { dropAttrs, dropLabel, enteredPlace, leftPlace } from './drag';

/** A page: a row that folds, with its layout and its settings, then its panels. */
export const pageView = StoryboardDef.fragment(
	(h, model: StoryboardModel, panels: Panels, page: ComicPage, at: number, open: boolean) => {
		const { comic, selection } = h.props;

		const number = at + 1;
		const slotsId = `storyboard-page-${number}-slots`;
		const current = selection._tag === 'Page' && selection.page === number;
		return h.li
			.key(`page-${at}`)
			.class(rowsStyles.page)
			.attrs({ 'aria-labelledby': `storyboard-page-${number}`, 'data-page': String(number) })
			.children(
				h.div.class(rowsStyles.pageRow).children(
					h.h3
						.class(rowsStyles.pageHeading)
						.attr('id', `storyboard-page-${number}`)
						.children(
							h.button
								.class(rowsStyles.fold)
								.attrs({
									type: 'button',
									'aria-expanded': open ? 'true' : 'false',
									'aria-controls': slotsId,
								})
								.on('click', StoryboardMessage.ToggledPage({ page: at }))
								.children(icon(h, open ? ChevronDown : ChevronRight), m.pageNumber({ number })),
						),
					h.span.class(rowsStyles.pageLayout).children(LAYOUT_NAMES[page.layout]()),
					// The page's address, which selects it and opens its settings; on a phone, the
					// Pages list closes and the page comes into view (#810, #892).
					h.a
						.class(rowsStyles.pageSettings)
						.attrs({
							href: AppRoute.Page.href({ params: { comicId: comic.id, page: number } }),
							'aria-label': m.pageSettings({ number }),
							...(current ? { 'aria-current': 'page' } : {}),
						})
						.children(icon(h, SlidersHorizontal)),
				),
				open ? misfitNote(h, comic, page.layout, rowsStyles.misfit) : null,
				h.ol
					.class(rowsStyles.pageGrid)
					.attrs({
						id: slotsId,
						'aria-label': m.pageSlots({ number }),
						...(open ? {} : { hidden: '' }),
					})
					.children(
						page.slots.map((panelId, slot) =>
							placeRow(h, model, panels, panelId, panelId ?? `empty-${slot}`, { page: at, slot }),
						),
					),
			);
	},
);

/** The one "Not in comic" area, under the pages (#892) or a Panels comic's panels (#896): every
 * panel kept out of the comic. A drop on it puts the dragged panel in its own page's tray, so it
 * stays near where it was. */
export const outArea = StoryboardDef.fragment(
	(h, model: StoryboardModel, panels: Panels, pages: ReadonlyArray<ComicPage>) => {
		const out = pages.flatMap(({ side }) => side);
		const outPlace: PanelPlace = { page: 0, slot: null };
		return out.length === 0 && !model.drag?.moved
			? null
			: h.div
					.class(rowsStyles.tray)
					.attrs({ role: 'group', 'aria-label': m.notInComic(), ...dropAttrs(model, outPlace) })
					.on('pointerenter', () => enteredPlace(model, outPlace))
					.on('pointerleave', () => leftPlace(model, outPlace))
					.children(
						h.h3.class(rowsStyles.trayHeading).attr('aria-hidden', 'true').children(m.notInComic()),
						h.ol.class(rowsStyles.panelList).children(
							out.map((panelId) =>
								h.li
									.key(panelId)
									.class(rowsStyles.cell)
									.children(panelView(h, model, panels, panelId)),
							),
						),
						dropLabel(h, model, outPlace),
					);
	},
);

/** A Panels comic's list (#896): its panels in reading order, with no pages. A drop on a panel
 * puts the dragged one in its place in the order. */
export const panelsList = StoryboardDef.fragment(
	(h, model: StoryboardModel, panels: Panels, pages: ReadonlyArray<ComicPage>) =>
		h.ol
			.class(rowsStyles.panelList)
			.children(
				pages.flatMap((page, at) =>
					page.slots.flatMap((panelId, slot) =>
						panelId === null
							? []
							: [placeRow(h, model, panels, panelId, panelId, { page: at, slot })],
					),
				),
			),
);
