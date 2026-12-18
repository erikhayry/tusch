import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { HeaderHeight } from './header-height';
import styles from './header.module.css';

/** The places global navigation names; every other view is reached from a comic. */
export const NavPlace = Schema.Literals(['library', 'settings']);

/** A line icon in the text's colour, which a screen reader skips: the link names it. */
const icon = <M>(h: Html.H<M>, path: string) =>
	h.svg
		.class(styles.icon)
		.attrs({
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			'stroke-width': '2',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round',
			'aria-hidden': 'true',
		})
		.children(h.path.attr('d', path));

// A row of books, and a gear's outline.
const LIBRARY_ICON = 'M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 14-4-1z';
const SETTINGS_ICON =
	'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z';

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
		const link = (place: typeof NavPlace.Type, href: string, label: string, path: string) =>
			h.li(
				h.a
					.class(styles.link)
					.attrs({
						href,
						'aria-current': h.props.current === place ? 'page' : undefined,
					})
					.children(icon(h, path), label),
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
										link('library', AppRoute.Library.href(), m.library(), LIBRARY_ICON),
										link('settings', AppRoute.Settings.href(), m.settings(), SETTINGS_ICON),
									),
							),
					),
			);
	},
});
