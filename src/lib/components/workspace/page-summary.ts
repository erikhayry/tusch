// What a page's settings say about the page itself (#890): the panels on it, each with its
// place, how many places are empty, and the first empty one, which "Add panel to this page" fills.
import { pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import type { Comic } from '#lib/types/comic.ts';
import { panelPlace } from './selection';

/** Page `at`, counted from 0; none when the comic has no such page. */
export const pageSummary = (comic: Comic, at: number) => {
	const page = pagesOf(comic)[at];
	if (page === undefined) {
		return null;
	}
	const panels = page.slots.flatMap((panelId, slot) => {
		const found = panelId === null ? null : panelPlace(comic, panelId);
		return found === null ? [] : [{ panel: found.panel, number: found.number, place: slot + 1 }];
	});
	const firstEmpty = page.slots.indexOf(null);
	return {
		panels,
		empty: page.slots.filter((panelId) => panelId === null).length,
		firstEmpty: firstEmpty === -1 ? null : firstEmpty,
	};
};
