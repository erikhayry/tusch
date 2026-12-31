// What comes before the pages: the cover, and the panels not in the comic.
import type { Html } from 'effect/ui/html';
import { pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import { CANVAS_COVER_ID, CANVAS_OUT_ID, hrefOf } from '../selection';
import { CanvasCover, canvasPanelRef } from '../canvas-refs';
import { OPENING } from '../../opening';
import { RevealOnCanvas } from '../canvas-mounts';
import styles from '../canvas.module.css';
import placeStyles from './places.module.css';
import type { Canvas } from './canvas-options';
import { picture } from './panel-cell';
import { dropAttrs, dropLabel, entered, landed, left, loose, snapOf } from './drag';

/** The cover: a link that selects it. A quick strip has none. */
const coverView = <M>(h: Html.H<M>, at: Canvas<M>) => {
	const { comic, selection } = at;
	if (comic.layout === 'strip') {
		return null;
	}
	const chosen = selection._tag === 'Cover';
	return h.a
		.key(chosen ? 'cover-selected' : 'cover-idle')
		.class(styles.panel, styles.cover)
		.ref(CanvasCover)
		.attrs({
			id: CANVAS_COVER_ID,
			[OPENING.cover]: '',
			href: hrefOf(comic.id, { _tag: 'Cover' }),
			...(chosen ? { 'aria-current': 'true' } : {}),
		})
		.children(
			h.span.class(styles.visuallyHidden).children(m.cover()),
			picture(h, comic.cover, true),
		);
};

/** A panel out of the comic, by title and with no number: readers never see it (#798, Decision 2). */
const outPanel = <M>(h: Html.H<M>, at: Canvas<M>, panelId: string) => {
	const { comic, moves, numbers, selectedId, zoom } = at;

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
	const shownAs = selected ? `selected-${zoom}` : 'idle';
	const link = h.a
		.key(`${panelId}-${shownAs}`)
		.class(placeStyles.outPanel)
		.ref(canvasPanelRef(panelId))
		.attrs({
			href: hrefOf(comic.id, { _tag: 'Panel', panelId }),
			draggable: 'false',
			...(selected ? { 'aria-current': 'true' } : {}),
		})
		.on('pointerdown', ({ button, pointerType, x, y }) =>
			button === 0 && pointerType !== 'touch' ? moves.onPress(panelId, x, y) : undefined,
		)
		.on('dragstart', () => undefined, { preventDefault: 'always' })
		.children(name);
	return h.li
		.key(panelId)
		.class(styles.outItem)
		.attrs({ ...loose(at, panelId), ...landed(at, panelId) })
		.children(selected ? link.onMount(RevealOnCanvas()) : link, snapOf(h, at, panelId));
};

/** The panels out of the comic, in one area under the cover. It takes a drop while a panel is
 * dragged, even with no panel out yet. */
const outArea = <M>(h: Html.H<M>, at: Canvas<M>) => {
	const outIds = pagesOf(at.comic).flatMap(({ side }) => side);
	const outPlace: PanelPlace = { page: 0, slot: null };
	return outIds.length === 0 && !at.moves.drag?.moved
		? null
		: h.div
				.class(styles.outArea)
				.attrs({
					id: CANVAS_OUT_ID,
					role: 'group',
					'aria-label': m.notInComic(),
					...dropAttrs(at, outPlace),
				})
				.on('pointerenter', () => entered(at, outPlace))
				.on('pointerleave', () => left(at, outPlace))
				.children(
					h.p.class(placeStyles.outHeading).attr('aria-hidden', 'true').children(m.notInComic()),
					h.ul
						.class(placeStyles.outList)
						.children(outIds.map((panelId) => outPanel(h, at, panelId))),
					dropLabel(h, at, outPlace),
				);
};

/** What comes before the pages: the cover, and what is not in the comic. */
export const coverColumn = <M>(h: Html.H<M>, at: Canvas<M>) => {
	const { comic } = at;
	const cover = coverView(h, at);
	const out = outArea(h, at);
	// An empty comic says so where its pages would be; the bottom bar adds its first panel (#805).
	const none =
		comic.panels.length === 0 ? h.p.class(placeStyles.noPanels).children(m.noPanelsYet()) : null;
	return cover === null && out === null && none === null
		? null
		: h.div.class(placeStyles.coverColumn).children(cover, none, out);
};
