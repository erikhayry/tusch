// A panel's row, and the row of a slot that may hold one.
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { StoredImage } from '../../stored-image/stored-image';
import { ScrollIntoView } from '../scroll-into-view';
import { hasOutOfDateLandscape, panelsNeedingImage, panelsNeedingLandscape } from '../needs-image';
import { hrefOf, type Selection, shownVariant } from '../selection';
import rowsStyles from '../storyboard.module.css';
import { StoryboardDef, StoryboardMessage, type StoryboardModel } from './model';
import { thumbRef } from './focus';
import { addingCard } from './add-panel';
import { dropAttrs, dropLabel, enteredPlace, leftPlace } from './drag';

/** A row's link, brought into view while it is the current one. */
export const link = StoryboardDef.fragment((h, target: Selection, key: string, current: boolean) =>
	(current ? h.a.onMount(ScrollIntoView()) : h.a)
		.class(rowsStyles.slot)
		.ref(thumbRef(key))
		.attr('href', hrefOf(h.props.comic.id, target))
		.attrs(current ? { 'aria-current': 'page' } : {}),
);

/** A row's small picture, or an empty square in its place. */
export const thumbnail = StoryboardDef.fragment((h, image: Comic['cover']) => {
	const shown = shownVariant(image);
	return shown && image
		? StoredImage(h, {
				key: shown.src,
				props: { src: shown.src, alt: '', width: shown.width, height: shown.height },
			})
		: h.span.class(rowsStyles.emptyThumb).attr('aria-hidden', 'true');
});

/** What each panel's row says of it: its number, and what its image still needs. */
export const panelsOf = (comic: Comic) => ({
	numbers: new Map(comic.panels.map((panel, index) => [panel.id, index + 1])),
	panelsById: new Map(comic.panels.map((panel) => [panel.id, panel])),
	needImage: new Set(panelsNeedingImage(comic).map(({ panel }) => panel.id)),
	needLandscape: new Set(panelsNeedingLandscape(comic).map(({ id }) => id)),
});
export type Panels = ReturnType<typeof panelsOf>;

/** A panel's row: its small picture and name, which select it, and the add card after it.
 * Its Move to… is in its settings (#892). */
export const panelView = StoryboardDef.fragment(
	(h, model: StoryboardModel, panels: Panels, panelId: string) => {
		const { comic, drawing, selection } = h.props;
		const { needImage, needLandscape, numbers, panelsById } = panels;

		const panel = panelsById.get(panelId);
		const number = numbers.get(panelId);
		if (panel === undefined || number === undefined) {
			return [];
		}
		const card = addingCard(h, model, number);
		return [
			link(
				h,
				{ _tag: 'Panel', panelId },
				panelId,
				selection._tag === 'Panel' && selection.panelId === panelId,
			)
				// Pointer drags are mouse and pen only (touch scrolls), and the browser's own
				// drag of a link or image would cancel the pointer's (REQ-713).
				.on('pointerdown', ({ button, pointerType, x, y }) =>
					button === 0 && pointerType !== 'touch'
						? StoryboardMessage.PressedThumb({ panelId, x, y })
						: undefined,
				)
				.on('dragstart', () => undefined, { preventDefault: 'always' })
				.attr('draggable', 'false')
				.children(
					thumbnail(h, panel.image),
					h.span.class(rowsStyles.slotLabel).children(m.panelNumber({ number })),
					h.span.class(rowsStyles.slotTitle).children(panel.editorialTitle),
					drawing === panelId ? h.span.class(rowsStyles.badge).children(m.drawingNow()) : null,
					// A strip's panel whose image couldn't be made (REQ-583-4).
					drawing !== panelId && needImage.has(panelId)
						? h.span
								.class(rowsStyles.badge)
								.children(h.span.attr('aria-hidden', 'true').children('⚠ '), m.needsImage())
						: null,
					// A Pages comic's panel with a portrait and no landscape yet (#898).
					drawing !== panelId && needLandscape.has(panelId)
						? h.span.class(rowsStyles.badge).children(m.needsLandscape())
						: null,
					// Its portrait was redrawn after its landscape was made (#883).
					drawing !== panelId && hasOutOfDateLandscape(comic, panel)
						? h.span.class(rowsStyles.badge).children(m.landscapeOutOfDate())
						: null,
				),
			card === null ? null : h.ul.class(rowsStyles.cellAdd).children(card),
		];
	},
);

/** A row in a page or the Panels list: a panel, or an empty slot to drop one in. */
export const placeRow = StoryboardDef.fragment(
	(
		h,
		model: StoryboardModel,
		panels: Panels,
		panelId: string | null,
		key: string,
		place: PanelPlace,
	) =>
		h.li
			.key(key)
			.class(rowsStyles.cell)
			.attrs(dropAttrs(model, place))
			.on('pointerenter', () => enteredPlace(model, place))
			.on('pointerleave', () => leftPlace(model, place))
			.children(
				panelId === null
					? h.span.class(rowsStyles.emptyCell).children(m.emptySlot())
					: panelView(h, model, panels, panelId),
				dropLabel(h, model, place),
			),
);
