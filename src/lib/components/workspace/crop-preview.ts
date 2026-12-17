import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { CropPreviewUrl } from '#lib/features/comics/client/crop-preview.ts';
import styles from './workspace.module.css';

/**
 * A character's head cut from its panel image here, for a crop that was never stored
 * (REQ-014, REQ-472-3). Until it is cut, the frame keeps its square and shows nothing.
 */
const CropPreviewNoDeps = Html.component({
	name: 'CropPreview',
	props: Schema.Struct({
		src: Schema.String,
		x: Schema.Number,
		y: Schema.Number,
		width: Schema.Number,
		height: Schema.Number,
	}),
	model: Schema.Struct({}),
	message: Schema.Never,
	queries: { url: { query: CropPreviewUrl, args: ({ props }) => props } },
}).make({
	init: () => ({}),
	update: ($) => $.model,
	// The tile names the character and panel, so the picture adds nothing to read aloud.
	view: (h) =>
		AsyncResult.isSuccess(h.queries.url)
			? h.img.class(styles.castHead).attrs({ src: h.queries.url.value, alt: '' })
			: h.span.class(styles.castHead).attr('aria-hidden', 'true'),
});

export const CropPreview = CropPreviewNoDeps.pipe(Component.provide(CropPreviewUrl.layer));
