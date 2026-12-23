// What a panel on the canvas shows while its image is made and as it arrives (#824): a pencil
// sketch over a moving background, then the new image inked, coloured and landing with a sound
// effect. All of it is decoration over the finished picture, so dropping it shows the picture,
// and screen readers hear only what the status bar says.
import type { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import type { ComicStyle, Panel, PanelImageAsset } from '#lib/types/comic.ts';
import { StoredImage } from '../stored-image/stored-image';
import { sketchOf } from './sketch';
import canvasStyles from './canvas/panel.module.css';
import styles from './drawing-effect.module.css';

/** What moves behind the sketch: speed lines, dots, or a lamp that sweeps. */
type Backdrop = 'lines' | 'dots' | 'lamp';

const BACKDROPS: Record<ComicStyle, Backdrop> = {
	anime: 'lines',
	'classic-marvel': 'lines',
	'franco-belgian': 'dots',
	manga: 'lines',
	noir: 'lamp',
	'newspaper-strip': 'dots',
	watercolour: 'dots',
	webtoon: 'lines',
	'pop-art': 'dots',
	'ukiyo-e': 'dots',
	'pencil-sketch': 'lines',
	linocut: 'lines',
	engraving: 'lines',
	'pixel-art': 'dots',
	'art-nouveau': 'dots',
	risograph: 'dots',
	crayon: 'dots',
	graffiti: 'lines',
	'stained-glass': 'lamp',
	custom: 'lines',
};

const SOUNDS: Record<Backdrop, () => string> = {
	lines: m.soundLines,
	dots: m.soundDots,
	lamp: m.soundLamp,
};

/** The sketch a drawing starts from, the same ready-made one as a panel with no image has. */
export const pencils = <M>(h: Html.H<M>, style: ComicStyle, panel: Panel) =>
	h.span
		.key('pencils')
		.class(styles.pencils)
		.attrs({ 'aria-hidden': 'true', 'data-pencils': BACKDROPS[style] })
		.children(
			h.span.class(styles.backdrop),
			h.span.class(canvasStyles.sketch).attr('data-sketch', sketchOf(panel)),
		);

/** Over the new picture: the pencils give way to the picture in ink, and the ink to its colours. */
export const inking = <M>(
	h: Html.H<M>,
	style: ComicStyle,
	panel: Panel,
	picture: PanelImageAsset,
) =>
	h.span
		.key('inking')
		.class(styles.inking)
		.attrs({ 'aria-hidden': 'true', 'data-inking': '' })
		.children(
			h.span.class(styles.ink).children(
				StoredImage(h, {
					key: `ink-${picture.src}`,
					props: { src: picture.src, alt: '', width: picture.width, height: picture.height },
				}),
			),
			pencils(h, style, panel),
		);

/** The new image's landing, over the panel's corner. */
export const sound = <M>(h: Html.H<M>, style: ComicStyle) =>
	h.span
		.key('sound')
		.class(canvasStyles.snap, styles.sound)
		.attrs({ 'aria-hidden': 'true', 'data-sound': '' })
		.children(SOUNDS[BACKDROPS[style]]());

/** The landed panel's word (#829): decoration, so screen readers hear only where focus went. */
export const snap = <M>(h: Html.H<M>) =>
	h.span.key('snap').class(canvasStyles.snap).attr('aria-hidden', 'true').children(m.snapped());

/** "Drawing" and the time, so it isn't the sketch alone that says so (#804). */
export const drawingMark = <M>(h: Html.H<M>, time: string) =>
	h.span
		.class(canvasStyles.badge)
		.children(h.span.children(m.drawingNow()), ' ', h.span.class(canvasStyles.time).children(time));
