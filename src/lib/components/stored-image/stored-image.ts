import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { StoredImageUrl } from '#lib/features/comics/client/stored-image.ts';
import { m } from '#lib/paraglide/messages.js';
import styles from './stored-image.module.css';

/** Bundled with the app, so it shows even when storage has nothing. */
const MISSING_IMAGE = '/missing-image.svg';

/**
 * One of the comic's images, read from this browser's storage. Until it is read, the frame
 * keeps its size and shows nothing, so the layout doesn't jump.
 */
const StoredImageNoDeps = Html.component({
	name: 'StoredImage',
	props: Schema.Struct({
		src: Schema.String,
		alt: Schema.String,
		width: Schema.Number,
		height: Schema.Number,
		/** Loads only as it comes near the screen; the Library's later covers (REQ-235-3). */
		lazy: Schema.optionalKey(Schema.Boolean),
	}),
	model: Schema.Struct({}),
	message: Schema.Never,
	queries: { url: { query: StoredImageUrl, args: ({ props }) => ({ src: props.src }) } },
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const { alt, width, height, lazy } = h.props;
		return AsyncResult.isSuccess(h.queries.url)
			? h.img.class(styles.image).attrs({
					src: h.queries.url.value,
					alt,
					width: String(width),
					height: String(height),
					loading: lazy ? 'lazy' : 'eager',
				})
			: AsyncResult.isFailure(h.queries.url)
				? // A file the browser lost: the placeholder says so, at the image's size (REQ-036).
					h.img.class(styles.image).attrs({
						src: MISSING_IMAGE,
						alt: alt === '' ? '' : m.imageMissing(),
						width: String(width),
						height: String(height),
					})
				: h.div
						.class(styles.frame)
						.attr('style', `aspect-ratio: ${width} / ${height}`)
						.attr('aria-hidden', 'true');
	},
});

export const StoredImage = StoredImageNoDeps.pipe(Component.provide(StoredImageUrl.layer));
