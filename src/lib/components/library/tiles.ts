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
