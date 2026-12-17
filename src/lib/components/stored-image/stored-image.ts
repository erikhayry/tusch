import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { StoredImageUrl } from '#lib/features/comics/client/stored-image.ts';
import styles from './stored-image.module.css';

/**
 * One of the comic's images, read from this browser's storage. Until it is read, and if it
 * can't be, the frame keeps its size and shows nothing, so the layout doesn't jump.
 */
const StoredImageNoDeps = Html.component({
	name: 'StoredImage',
	props: Schema.Struct({
		src: Schema.String,
		alt: Schema.String,
		width: Schema.Number,
		height: Schema.Number,
	}),
	model: Schema.Struct({}),
	message: Schema.Never,
	queries: { url: { query: StoredImageUrl, args: ({ props }) => ({ src: props.src }) } },
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const { alt, width, height } = h.props;
		return AsyncResult.isSuccess(h.queries.url)
			? h.img
					.class(styles.image)
					.attrs({ src: h.queries.url.value, alt, width: String(width), height: String(height) })
			: h.div
					.class(styles.frame)
					.attr('style', `aspect-ratio: ${width} / ${height}`)
					.attr('aria-hidden', 'true');
	},
});

export const StoredImage = StoredImageNoDeps.pipe(Component.provide(StoredImageUrl.layer));
