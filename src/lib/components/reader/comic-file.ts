import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { ComicSchema } from '#lib/types/comic.ts';
import { ReaderContent } from './reader-content';
import { panelCount } from './reading-order';
import styles from './reader.module.css';

/**
 * The comic as the downloaded file shows it (REQ-88): the Reader's comic and its end card,
 * with nothing to press, since the file has no script. Its pictures are in the comic.
 */
export const ComicFile = Html.component({
	name: 'ComicFile',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema }),
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const { title, comic } = h.props;
		return h.div.class(styles.reader).children(
			h.main.class(styles.main).children(
				ReaderContent(h, { props: { title, comic } }),
				h.section
					.class(styles.end)
					.attr('aria-label', m.theEnd())
					.children(
						h.p.class(styles.theEnd).children(m.theEnd()),
						h.p.class(styles.count).children(panelCount(comic)),
					),
			),
		);
	},
});
