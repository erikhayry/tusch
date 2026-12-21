// The Library's filters in its side panel (#788): all comics, quick strips, and one per
// series, each with its count. Pure, so each rule is tested on its own.
import { groupKeyOf, shelfOf, type ShelfEntry } from '#lib/features/comics/client/series.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { titleOf } from './tiles';

/** The filter the Library opens on, and falls back to when the chosen one empties. */
export const ALL_COMICS = 'all';
const QUICK_STRIPS = 'strips';
const SERIES = 'series:';

type LibraryFilter = { readonly value: string; readonly label: string; readonly count: number };

const isStrip = (comic: Comic) => comic.layout === 'strip';

/**
 * The filters to offer: "All comics", "Quick strips" while there is one, and each series of
 * two or more episodes, named after its first comic, in shelf order.
 */
export function filtersOf(comics: ReadonlyArray<Comic>): ReadonlyArray<LibraryFilter> {
	const strips = comics.filter(isStrip).length;
	const series = shelfOf(comics).flatMap((entry) =>
		entry._tag === 'Series' && entry.comics[0]
			? [
					{
						value: `${SERIES}${entry.key}`,
						label: m.seriesFilter({ title: titleOf(entry.comics[0]) }),
						count: entry.comics.length,
					},
				]
			: [],
	);
	return [
		{ value: ALL_COMICS, label: m.allComics(), count: comics.length },
		...(strips > 0 ? [{ value: QUICK_STRIPS, label: m.quickStrips(), count: strips }] : []),
		...series,
	];
}

/** The chosen filter while it is offered; one with nothing left goes back to "All comics". */
export const activeFilterOf = (comics: ReadonlyArray<Comic>, chosen: string) =>
	filtersOf(comics).some(({ value }) => value === chosen) ? chosen : ALL_COMICS;

/**
 * What the shelf shows under a filter: every comic with its series stacked, or only the
 * quick strips, or one series' episodes in order, each as a single tile.
 */
export function shelfUnder(
	comics: ReadonlyArray<Comic>,
	chosen: string,
): ReadonlyArray<ShelfEntry> {
	const filter = activeFilterOf(comics, chosen);
	if (filter === ALL_COMICS) {
		return shelfOf(comics);
	}
	const shown =
		filter === QUICK_STRIPS
			? comics.filter(isStrip)
			: comics.filter((comic) => `${SERIES}${groupKeyOf(comic)}` === filter);
	return shown.map((comic) => ({ _tag: 'Single', comic }));
}
