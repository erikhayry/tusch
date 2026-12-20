import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { LibraryBig, Settings, type IconNode } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { icon } from '../icon/icon';
import { HeaderHeight } from './header-height';
import styles from './header.module.css';

/** The places global navigation names; every other view is reached from a comic. */
export const NavPlace = Schema.Literals(['library', 'settings']);

/** The header every view but the Reader shows (REQ-294-1): the wordmark and global navigation. */
export const Header = Html.component({
	name: 'Header',
	props: Schema.Struct({ current: Schema.NullOr(NavPlace) }),
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => {
		const link = (place: typeof NavPlace.Type, href: string, label: string, glyph: IconNode) =>
			h.li(
				h.a
					.class(styles.link)
					.attrs({
						href,
						'aria-current': h.props.current === place ? 'page' : undefined,
					})
					.children(icon(h, glyph), label),
			);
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
										link('library', AppRoute.Library.href(), m.library(), LibraryBig),
										link('settings', AppRoute.Settings.href(), m.settings(), Settings),
									),
							),
					),
			);
	},
});
