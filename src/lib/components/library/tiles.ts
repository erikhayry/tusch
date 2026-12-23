// What the Library shows per tile, and where focus goes after a delete. Pure, so each is
// tested on its own.
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { styleName } from '../comic-styles/comic-styles';

/** How many covers load at once; the rest load as they come near (REQ-235-3). */
export const EAGER_COVERS = 4;

/** A comic's title, or "Untitled comic" when it has none (REQ-236-3). */
export const titleOf = (comic: Comic) =>
	comic.title.trim() === '' ? m.untitledComic() : comic.title;

/** "Anime · 12 panels" (REQ-295-1). */
export const detailsOf = (comic: Comic) =>
	`${styleName(comic.style)} · ${
		comic.panels.length === 1 ? m.panelCountOne() : m.panelCountMany({ count: comic.panels.length })
	}`;

/** The picture the Library shows for a cover or a panel: the portrait, or else the landscape. */
const shownOf = (image: Comic['cover']) => image?.portrait ?? image?.landscape;

/** A comic's panel pictures, in panel order. */
const picturesOf = (comic: Comic) =>
	comic.panels.flatMap(({ image }) => {
		const shown = shownOf(image);
		return shown === undefined ? [] : [shown];
	});

/** How many pictures the banner slants, and a cover fans out (#826). */
export const BANNER_PICTURES = 4;
const FAN_PICTURES = 3;

/** The panel pictures a cover flicks through when it is fanned out: its first few. */
export const fanOf = (comic: Comic) => picturesOf(comic).slice(0, FAN_PICTURES);

/**
 * The banner over the comics (#826): the comic changed last (#969), or made last among those
 * with no time kept, how many of its panels have no image
 * yet and the first of those, where "Keep drawing" goes. With four panel pictures it shows
 * them slanted; with fewer its cover fills it, or its first picture when it has no cover. A
 * comic with no picture at all has no banner.
 */
export const bannerOf = (comics: ReadonlyArray<Comic>) => {
	// The later of two with the same time, so comics with none fall back on their order.
	const comic = comics.reduce<Comic | undefined>(
		(latest, each) =>
			latest === undefined || (each.editedAt ?? 0) >= (latest.editedAt ?? 0) ? each : latest,
		undefined,
	);
	if (comic === undefined) {
		return null;
	}
	const pictures = picturesOf(comic);
	const whole = shownOf(comic.cover) ?? pictures[0];
	if (whole === undefined) {
		return null;
	}
	const missing = comic.panels.filter(({ image }) => shownOf(image) === undefined);
	const slanted = pictures.length >= BANNER_PICTURES;
	return {
		comic,
		slanted,
		pictures: slanted ? pictures.slice(0, BANNER_PICTURES) : [whole],
		missing: missing.length,
		next: missing[0]?.id ?? null,
	};
};

/**
 * The comic whose menu button takes focus after `deleted` goes: the next one, or the one
 * before when it was last, or none when it was the only one (REQ-225-5).
 */
export function focusAfterDelete(ids: ReadonlyArray<string>, deleted: string): string | null {
	const index = ids.indexOf(deleted);
	const rest = ids.filter((id) => id !== deleted);
	if (index === -1 || rest.length === 0) {
		return null;
	}
	return rest[Math.min(index, rest.length - 1)] ?? null;
}
