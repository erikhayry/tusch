import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component, Mount, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { StoredImageUrl } from '#lib/features/comics/client/stored-image.ts';
import { m } from '#lib/paraglide/messages.js';
import { NearOnView } from '../workspace/canvas-mounts';
import styles from './stored-image.module.css';

/** Bundled with the app, so it shows even when storage has nothing. */
const MISSING_IMAGE = '/missing-image.svg';

const StoredImageMessage = UiSchema.TaggedEnum({
	/** The frame has come near the view, so a lazy image wants its full picture (#902). */
	Near: {},
});

/**
 * One of the comic's images, read from this browser's storage. Until it is read, the frame
 * keeps its size and shows nothing, so the layout doesn't jump.
 *
 * A picture drawn with `copy` shows its small copy, blurred, at the image's size, until `copy`
 * is false; a `lazy` one does so until it comes near the view. The full image then replaces the
 * copy and stays (#902).
 */
const StoredImageNoDeps = Html.component({
	name: 'StoredImage',
	props: Schema.Struct({
		src: Schema.String,
		alt: Schema.String,
		width: Schema.Number,
		height: Schema.Number,
		/** Shows the blurred copy while true (a page far from the canvas's view). */
		copy: Schema.optionalKey(Schema.Boolean),
		/** Shows the blurred copy until the frame comes near the view (the Library's covers). */
		lazy: Schema.optionalKey(Schema.Boolean),
		/** The browser's own loading hint, which the Library sets for its later covers (REQ-235-3). */
		loading: Schema.optionalKey(Schema.Literals(['eager', 'lazy'])),
	}),
	model: Schema.Struct({ near: Schema.Boolean }),
	message: StoredImageMessage,
	queries: {
		image: {
			query: StoredImageUrl,
			args: ({ props, model }) => ({
				src: props.src,
				small: props.copy === true || (props.lazy === true && !model.near),
			}),
		},
	},
}).make({
	init: () => ({ near: false }),
	update: {
		Near: () => ({ near: true }),
	},
	view: (h, model) => {
		const { alt, width, height, lazy, copy, loading = 'eager' } = h.props;
		// A lazy picture still waiting for the view watches for it; once near it never waits again.
		const watch = lazy === true && !model.near && copy !== true;
		const frame = h.div
			.class(styles.frame)
			.attr('style', `aspect-ratio: ${width} / ${height}`)
			.attr('aria-hidden', 'true');
		if (AsyncResult.isSuccess(h.queries.image)) {
			const { url, small } = h.queries.image.value;
			const img = small
				? h.img.class(styles.image, styles.copy).attrs({
						src: url,
						// A copy the screen reader can't tell from the full image is hidden, as it has no alt.
						alt,
						// Without an alt the copy is hidden, as the full image would be: it is never heard.
						...(alt === '' ? { 'aria-hidden': 'true' } : {}),
						'data-small': '',
						width: String(width),
						height: String(height),
						loading,
					})
				: h.img.class(styles.image, styles.full).attrs({
						src: url,
						alt,
						width: String(width),
						height: String(height),
						loading,
					});
			return watch
				? img.onMount(
						NearOnView({ margin: '0px' }).pipe(Mount.map(() => StoredImageMessage.Near())),
					)
				: img;
		}
		if (AsyncResult.isFailure(h.queries.image)) {
			// A file the browser lost: the placeholder says so, at the image's size (REQ-036).
			return h.img.class(styles.image).attrs({
				src: MISSING_IMAGE,
				alt: alt === '' ? '' : m.imageMissing(),
				width: String(width),
				height: String(height),
			});
		}
		return watch
			? frame.onMount(
					NearOnView({ margin: '0px' }).pipe(Mount.map(() => StoredImageMessage.Near())),
				)
			: frame;
	},
});

export const StoredImage = StoredImageNoDeps.pipe(Component.provide(StoredImageUrl.layer));
