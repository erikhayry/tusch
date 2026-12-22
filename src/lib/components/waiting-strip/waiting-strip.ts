import type { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import styles from './waiting-strip.module.css';

/**
 * The strip's four panels (docs/canvas-editor/playful/design.md, "Blot"): a bundled drawing
 * each, and a caption that sits at the panel's top or foot, clear of Blot.
 */
const PANELS = [
	{ picture: '/strip/1.svg', caption: () => m.waitingStripCaption1(), place: styles.top },
	{ picture: '/strip/2.svg', caption: () => m.waitingStripCaption2(), place: styles.foot },
	{ picture: '/strip/3.svg', caption: () => m.waitingStripCaption3(), place: styles.top },
	{ picture: '/strip/4.svg', caption: () => m.waitingStripCaption4(), place: styles.foot },
] as const;

/**
 * A comic strip to read while a comic is written (#823): Blot runs out of ink. Its panels
 * appear one at a time and then it starts over; with reduced motion all four show at once.
 * It is decoration, so a screen reader skips it: the activity card says what is going on.
 */
export const waitingStrip = <M>(h: Html.H<M>) =>
	h.div
		.class(styles.strip)
		.attr('aria-hidden', 'true')
		.children(
			PANELS.map(({ picture, caption, place }) =>
				h.div
					.class(styles.frame)
					.children(
						h.div
							.class(styles.panel)
							.children(
								h.img.attrs({ src: picture, alt: '' }),
								h.span.class(styles.caption).class(place).children(caption()),
							),
					),
			),
		);
