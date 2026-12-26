// The comic made last, over the comics (#826).
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import type { Comic } from '#lib/types/comic.ts';
import { StoredImage } from '../../stored-image/stored-image';
import styles from './comics.module.css';
import { activeFilterOf, ALL_COMICS } from '../filters';
import { bannerOf, titleOf } from '../tiles';
import kit from '../../kit/controls.module.css';
import { LibraryDef, type LibraryModel } from './model';

/** The banner's title, which describes its two links. */
const BANNER_TITLE_ID = 'library-banner-title';

/** How many of the comic's panels have no image yet. */
const missingText = (missing: number) => {
	if (missing === 0) {
		return m.everyPanelDrawn();
	}
	return missing === 1 ? m.panelsWithoutImageOne() : m.panelsWithoutImageMany({ count: missing });
};

/** The comic made last, over the comics (#826). Its pictures are decoration. */
export const banner = LibraryDef.fragment((h, model: LibraryModel, value: ReadonlyArray<Comic>) => {
	const found = activeFilterOf(value, model.filter) === ALL_COMICS ? bannerOf(value) : null;
	if (found === null) {
		return null;
	}
	const { comic, pictures, slanted, missing, next } = found;
	const params = { comicId: comic.id };
	return h.section
		.key('banner')
		.class(styles.banner)
		.attr('aria-label', m.latestComic())
		.children(
			h.div.class(styles.bannerText).children(
				h.p.class(styles.bannerTitle).attr('id', BANNER_TITLE_ID).children(titleOf(comic)),
				h.p.children(missingText(missing)),
				h.div.class(styles.actions).children(
					h.a
						.class(kit.button, kit.primary)
						.attrs({
							href:
								next === null
									? AppRoute.Comic.href({ params })
									: AppRoute.Panel.href({ params: { ...params, panelId: next } }),
							'aria-describedby': BANNER_TITLE_ID,
						})
						.children(m.keepDrawing()),
					h.a
						.class(kit.button)
						.attrs({
							href: AppRoute.Reader.href({ params }),
							'aria-describedby': BANNER_TITLE_ID,
						})
						.children(m.read()),
				),
			),
			h.div
				.class(styles.bannerPictures)
				.attrs({ 'aria-hidden': 'true', ...(slanted ? { 'data-slanted': '' } : {}) })
				.children(
					pictures.map(({ src, width, height }) =>
						h.span
							.key(src)
							.class(styles.bannerPicture)
							.children(
								StoredImage(h, {
									key: `banner-${src}`,
									props: { src, alt: '', width, height, lazy: true },
								}),
							),
					),
				),
		);
});
