// A kids comic's cover screen (docs/v2/ux-proposal.md, "Kids mode"; #758): the portrait cover,
// drawn and redrawn in the App-held picture slot, and the way on to panel 1.
import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { ComicSchema } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './kids-cover.module.css';
import kit from '../kit/controls.module.css';

export const KidsCover = Html.component({
	name: 'KidsCover',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema }),
	model: Schema.Struct({}),
	message: Schema.Never,
	reads: { preferences: PreferencesNoDeps },
	slots: ['panelImage'],
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const { title, comic } = h.props;
		const [first] = comic.panels;
		return h.div.class(styles.root).children(
			h.div.class(styles.bar).children(
				h.a.class(kit.button).attr('href', AppRoute.Library.href()).children(m.library()),
				h.h1.class(styles.heading).children(m.kidsCoverHeading({ title })),
				h.a
					.class(kit.button)
					.attr('href', AppRoute.Reader.href({ params: { comicId: comic.id } }))
					.children(m.kidsReadMyComic()),
			),
			h.div
				.class(styles.columns)
				.children(
					h.div.class(styles.picture).children(h.slots.panelImage),
					h.reads.preferences.ai ? h.p.class(styles.hint).children(m.kidsCoverHint()) : null,
				),
			h.nav
				.class(styles.nav)
				.attr('aria-label', m.kidsPanels())
				.children(
					first
						? h.a
								.class(kit.button)
								.attr(
									'href',
									AppRoute.Panel.href({ params: { comicId: comic.id, panelId: first.id } }),
								)
								.children(m.kidsNextPanel())
						: null,
				),
		);
	},
});
