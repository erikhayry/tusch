import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { LibraryBig, Settings, type IconNode } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { icon } from '../icon/icon';
import { HeaderHeight } from './header-height';
import styles from './header.module.css';

/**
 * The header every view but the Reader and the Library shows (REQ-294-1): the wordmark and
 * global navigation. Neither link is ever the current page: the Library has its own side
 * panel (#787), and Settings is a dialog over the screen (#793).
 */
export const Header = Html.component({
	name: 'Header',
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const link = (href: string, label: string, glyph: IconNode) =>
			h.li(h.a.class(styles.link).attr('href', href).children(icon(h, glyph), label));
		return h.header
			.class(styles.root)
			.onMount(HeaderHeight())
			.children(
				h.div
					.class(styles.bar)
					.children(
						h.a.class(styles.wordmark).attr('href', AppRoute.Library.href()).children(m.tusch()),
						h.nav
							.attr('aria-label', m.mainNavigation())
							.children(
								h.ul
									.class(styles.links)
									.children(
										link(AppRoute.Library.href(), m.library(), LibraryBig),
										link(AppRoute.Settings.href(), m.settings(), Settings),
									),
							),
					),
			);
	},
});
