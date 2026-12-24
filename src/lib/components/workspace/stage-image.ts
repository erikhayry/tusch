import type { Renderer } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import type { Comic, ImageVariant } from '#lib/types/comic.ts';
import { bylineOf, lookBox } from '../box-looks/box-looks';
import { StoredImage } from '../stored-image/stored-image';
import { shownVariant } from './selection';
import styles from './stage-image.module.css';

/**
 * The image the stage shows, large, in a frame that keeps its shape; `empty` says there is
 * none yet. The frame can take focus, so focus can go to a new image (REQ-301-2). With a
 * `variant`, it shows that one, and an empty frame in its shape when the image lacks it.
 */
/** Marks the frame a new image takes focus in, so a later check knows focus is still there (#881). */
export const STAGE_IMAGE = 'data-stage-image';

export const stageImage = <M>(
	h: Html.H<M>,
	image: Comic['cover'],
	empty: string | null,
	options: {
		readonly ref?: Renderer.Ref<HTMLDivElement>;
		readonly variant?: ImageVariant;
		/** The comic whose title box, with its writer's, is drawn over the image, as the cover carries it. */
		readonly title?: Pick<Comic, 'title' | 'writer' | 'style' | 'boxLooks'> | null;
	} = {},
) => {
	const shown = options.variant ? image?.[options.variant] : shownVariant(image);
	const byline = options.title ? bylineOf(options.title) : null;
	const frame = h.div.class(styles.frame).attrs({ tabindex: '-1', [STAGE_IMAGE]: '' });
	return (options.ref ? frame.ref(options.ref) : frame).children(
		options.title
			? h.div
					.class(styles.coverTitle)
					.children(
						lookBox(h, options.title, 'title', options.title.title),
						byline === null ? null : lookBox(h, options.title, 'writer', byline),
					)
			: null,
		shown && image
			? StoredImage(h, {
					key: shown.src,
					props: { src: shown.src, alt: image.alt, width: shown.width, height: shown.height },
				})
			: h.p
					.class(styles.emptyFrame)
					.attr('data-variant', options.variant ?? 'portrait')
					.children(empty),
	);
};
