// A panel in its place, with its picture, its sketch or its drawing going on.
import type { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import type { Panel, ResponsivePanelImage } from '#lib/types/comic.ts';
import { StoredImage } from '../../stored-image/stored-image';
import { hrefOf } from '../selection';
import { canvasPanelRef } from '../canvas-refs';
import { RevealOnCanvas } from '../canvas-mounts';
import { drawingMark, inking, pencils, sound } from '../drawing-effect';
import { newPicture } from '../inking';
import { hasOutOfDateLandscape } from '../needs-image';
import { sketchOf } from '../sketch';
import styles from '../canvas.module.css';
import panelStyles from './panel.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import type { Canvas } from './canvas-options';
import { boxes, editableBoxes } from './boxes';
import { loose, snapOf } from './drag';

/** The picture a cell shows: the variant its shape needs, as the Reader picks it. */
const variantOf = (image: ResponsivePanelImage | undefined, tall: boolean) =>
	tall ? (image?.portrait ?? image?.landscape) : (image?.landscape ?? image?.portrait);

/**
 * A panel with no image looks started (#830): a faint ready-made sketch, picked by how many
 * characters the panel has. Decoration: the Draw button beside the link says that the panel has
 * no image.
 */
const sketch = <M>(h: Html.H<M>, panel: Panel) =>
	h.span.class(panelStyles.sketch).attrs({ 'aria-hidden': 'true', 'data-sketch': sketchOf(panel) });

/**
 * A picture. Until its page is near the view it shows the picture's small copy, blurred
 * (#902), so a long comic's pages are not empty; only the full pictures load once near (REQ-039).
 */
export const picture = <M>(
	h: Html.H<M>,
	image: ResponsivePanelImage | undefined,
	tall: boolean,
	shown = true,
	panel?: Panel,
) => {
	const variant = variantOf(image, tall);
	return variant === undefined
		? panel === undefined
			? h.span.class(panelStyles.emptyFrame).attr('aria-hidden', 'true')
			: sketch(h, panel)
		: StoredImage(h, {
				key: variant.src,
				props: {
					src: variant.src,
					alt: '',
					width: variant.width,
					height: variant.height,
					copy: !shown,
				},
			});
};

const inkedIn = <M>(at: Canvas<M>, panelId: string, tall: boolean) =>
	newPicture(at.edits.inked, panelId, variantOf(at.numbers.get(panelId)?.panel.image, tall));

/** A panel: a link that selects it, outlined while it is selected. */
export const panelCell = <M>(
	h: Html.H<M>,
	at: Canvas<M>,
	panelId: string,
	tall: boolean,
	shown: boolean,
) => {
	const { comic, edits, moves, numbers, selectedId, zoom } = at;

	const found = numbers.get(panelId);
	if (found === undefined) {
		return null;
	}
	const selected = panelId === selectedId;
	const drawing = edits.drawing === panelId;
	const inked = inkedIn(at, panelId, tall);
	const link = h.a
		// Keyed by whether it is selected, and the zoom, so it is brought into view each time it
		// is chosen and each time the zoom changes (#797).
		.key(`${panelId}-${selected ? `selected-${zoom}` : 'idle'}`)
		.class(styles.panel)
		.ref(canvasPanelRef(panelId))
		.attrs({
			href: hrefOf(comic.id, { _tag: 'Panel', panelId }),
			draggable: 'false',
			...(selected ? { 'aria-current': 'true' } : {}),
		})
		// A press is a drag once it moves (#799): mouse and pen only, as touch scrolls, and the
		// browser's own drag of a link would take the pointer (REQ-713).
		.on('pointerdown', ({ button, pointerType, x, y }) =>
			button === 0 && pointerType !== 'touch' ? moves.onPress(panelId, x, y) : undefined,
		)
		.on('dragstart', () => undefined, { preventDefault: 'always' })
		// Named by its own text, so its name and what it shows don't disagree: the boxes are
		// hidden from screen readers, and the name is in the link, unseen.
		.children(
			h.span.class(styles.visuallyHidden).children(m.panelNumber({ number: found.index + 1 })),
			picture(h, found.panel.image, tall, shown, found.panel),
			drawing ? pencils(h, comic.style, found.panel) : null,
			inked === undefined ? null : inking(h, comic.style, found.panel, inked),
			// The selected panel's boxes are drawn over it as buttons instead.
			selected ? null : boxes(h, at, found.panel),
		);
	// The frame is what comes into view, so it is keyed as its link is (#797).
	const frame = h.div
		.key(`frame-${panelId}-${selected ? `selected-${zoom}` : 'idle'}`)
		.class(styles.panelFrame)
		.attr('data-drawing', drawing ? '' : undefined)
		.attrs(loose(at, panelId))
		.children(
			link,
			selected ? editableBoxes(h, at, found.panel) : null,
			// Beside the link, so its name stays the panel's number (REQ-301).
			// The time isn't in a live region: the status bar announces the drawing once.
			drawing ? drawingMark(h, edits.drawingTime) : null,
			// A panel with no image offers to draw it, where the sketch is (#830).
			!drawing && edits.onDraw !== null && variantOf(found.panel.image, tall) === undefined
				? h.button
						.class(kit.primary, panelStyles.drawSketch)
						// Named with its panel, and that it has no image: the sketch is decoration.
						.attrs({
							type: 'button',
							'aria-haspopup': 'dialog',
							'aria-label': m.drawPanelNoImage({ number: found.index + 1 }),
							...usesAi(),
						})
						.on('click', edits.onDraw(panelId))
						.children(aiLabel(h, m.draw()))
				: null,
			// Its portrait was redrawn after its landscape was made (#883).
			!drawing && hasOutOfDateLandscape(comic, found.panel)
				? h.span.class(panelStyles.badge).children(m.landscapeOutOfDate())
				: null,
		);
	return selected ? frame.onMount(RevealOnCanvas()) : frame;
};

/** What a cell says for a moment: its panel landed, or its new image did. */
export const word = <M>(h: Html.H<M>, at: Canvas<M>, panelId: string | null, tall: boolean) =>
	panelId !== null && inkedIn(at, panelId, tall)
		? sound(h, at.comic.style)
		: snapOf(h, at, panelId);
