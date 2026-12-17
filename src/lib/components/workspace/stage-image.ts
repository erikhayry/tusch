import type { Renderer } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import type { Comic } from '#lib/types/comic.ts';
import { StoredImage } from '../stored-image/stored-image';
import { shownVariant } from './selection';
import styles from './workspace.module.css';

/**
 * The image the stage shows, large, in a frame that keeps its shape; `empty` says there is
 * none yet. The frame can take focus, so focus can go to a new image (REQ-301-2).
 */
export const stageImage = <M>(
	h: Html.H<M>,
	image: Comic['cover'],
	empty: string,
	ref?: Renderer.Ref<HTMLDivElement>,
) => {
	const shown = shownVariant(image);
	const frame = h.div.class(styles.frame).attr('tabindex', '-1');
	return (ref ? frame.ref(ref) : frame).children(
		shown && image
			? StoredImage(h, {
					key: shown.src,
					props: { src: shown.src, alt: image.alt, width: shown.width, height: shown.height },
				})
			: h.p.class(styles.emptyFrame).children(empty),
	);
};
