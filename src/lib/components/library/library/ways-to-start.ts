// The ways to start a comic, each a card that opens New comic on that kind.
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { type ComposerMode, newComicDialogId } from '../../composer/composer-input';
import styles from './ways-to-start.module.css';
import { LibraryDef } from './model';

/**
 * The ways to start a comic, as cards above the comics (#787): each opens the composer on
 * its tab. Built per draw, so the words follow the language.
 */
const waysToStart = (): ReadonlyArray<{
	readonly key: ComposerMode;
	readonly title: string;
	readonly hint: string;
	readonly href: string;
}> => [
	{ key: 'full', title: m.fullComic(), hint: m.fullComicHint(), href: AppRoute.Composer.href() },
	{
		key: 'strip',
		title: m.quickStrip(),
		hint: m.quickStripCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'strip' } }),
	},
	{
		key: 'written',
		title: m.writeMyOwn(),
		hint: m.writeMyOwnCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'written' } }),
	},
	{
		key: 'kids',
		title: m.kidsComic(),
		hint: m.kidsComicCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'kids' } }),
	},
	{
		key: 'episode',
		title: m.newEpisode(),
		hint: m.newEpisodeCardHint(),
		href: AppRoute.Composer.href({ search: { mode: 'episode' } }),
	},
];

/** The ways to start a comic. */
export const cards = LibraryDef.fragment((h) => {
	// With AI switched off, only the kinds made by hand (#1028).
	const ways = waysToStart().filter(
		({ key }) => h.reads.preferences.ai || key === 'written' || key === 'episode',
	);
	return h.ul
		.class(styles.cards)
		.attr('aria-label', m.waysToStart())
		.children(
			ways.map(({ key, title, hint, href }) =>
				h.li.key(key).children(
					h.a
						.class(styles.card)
						.attr('href', href)
						// Where focus goes when New comic on this kind closes (#838).
						.attr('data-final-focus', newComicDialogId(key))
						// Named by what it shows, both lines; the space keeps them apart in the name
						// (WCAG 2.5.3, label in name). The grid doesn't draw it.
						.children(
							h.span.class(styles.cardTitle).children(title),
							' ',
							h.span.class(styles.cardHint).children(hint),
						),
				),
			),
		);
});
