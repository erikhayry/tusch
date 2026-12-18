import type { Renderer } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import type { Comic, ImageVariant } from '#lib/types/comic.ts';
import { StoredImage } from '../stored-image/stored-image';
import { shownVariant } from './selection';
import styles from './workspace.module.css';

/**
 * The image the stage shows, large, in a frame that keeps its shape; `empty` says there is
 * none yet. The frame can take focus, so focus can go to a new image (REQ-301-2). With a
 * `variant`, it shows that one, and an empty frame in its shape when the image lacks it.
 */
export const stageImage = <M>(
	h: Html.H<M>,
	image: Comic['cover'],
	empty: string | null,
	options: {
		readonly ref?: Renderer.Ref<HTMLDivElement>;
		readonly variant?: ImageVariant;
		/** Drawn over the image, as the cover carries the comic's title. */
		readonly title?: string | null;
	} = {},
) => {
	const shown = options.variant ? image?.[options.variant] : shownVariant(image);
	const frame = h.div.class(styles.frame).attr('tabindex', '-1');
	return (options.ref ? frame.ref(options.ref) : frame).children(
		options.title ? h.p.class(styles.coverTitle).children(options.title) : null,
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
