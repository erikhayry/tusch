import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { StoredImageUrl } from '#lib/features/comics/client/stored-image.ts';
import { m } from '#lib/paraglide/messages.js';
import styles from './reader.module.css';

/** Bundled with the app, so it shows even when storage has nothing (REQ-036). */
const MISSING_IMAGE = '/missing-image.svg';

const VariantSchema = Schema.Struct({
	src: Schema.String,
	width: Schema.Number,
	height: Schema.Number,
});

/**
 * An image with both variants, as a `<picture>`: the browser shows the landscape one on a
 * landscape screen and the portrait one otherwise (REQ-103-5, REQ-280-2). Both files are read
 * from this browser's storage first; until then the box shows nothing.
 */
const ReaderPictureNoDeps = Html.component({
	name: 'ReaderPicture',
	props: Schema.Struct({ portrait: VariantSchema, landscape: VariantSchema, alt: Schema.String }),
	model: Schema.Struct({}),
	message: Schema.Never,
	queries: {
		portrait: {
			query: StoredImageUrl,
			args: ({ props }) => ({ src: props.portrait.src, small: false }),
		},
		landscape: {
			query: StoredImageUrl,
			args: ({ props }) => ({ src: props.landscape.src, small: false }),
		},
	},
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const { portrait, landscape, alt } = h.props;
		const { portrait: portraitUrl, landscape: landscapeUrl } = h.queries;
		if (AsyncResult.isFailure(portraitUrl) || AsyncResult.isFailure(landscapeUrl)) {
			return h.img.attrs({
				src: MISSING_IMAGE,
				alt: alt === '' ? '' : m.imageMissing(),
				width: String(portrait.width),
				height: String(portrait.height),
			});
		}
		// Until both files are read, the box stays empty.
		if (!AsyncResult.isSuccess(portraitUrl) || !AsyncResult.isSuccess(landscapeUrl)) {
			return h.picture.class(styles.picture);
		}
		return h.picture.class(styles.picture).children(
			h.source.attrs({
				// On screen only: printed pages are portrait, so print shows the portrait image (REQ-89-4).
				media: 'screen and (orientation: landscape)',
				srcset: landscapeUrl.value.url,
				width: String(landscape.width),
				height: String(landscape.height),
			}),
			h.img.attrs({
				src: portraitUrl.value.url,
				alt,
				width: String(portrait.width),
				height: String(portrait.height),
			}),
		);
	},
});

export const ReaderPicture = ReaderPictureNoDeps.pipe(Component.provide(StoredImageUrl.layer));
