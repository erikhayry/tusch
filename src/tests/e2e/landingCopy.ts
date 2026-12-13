import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { styleName } from './comicStyles';

/**
 * The copy of the home view (#295), read from the messages so the tests follow the locale.
 * The strings are getters, so a message is read when a test uses it, not when this module
 * loads: the step loader imports it alongside the messages (CI's bddgen once failed with
 * `m.yourComics is not a function` in one shard, #510).
 */
export const LANDING_COPY = {
	get yourComics() {
		return m.yourComics();
	},
	get noCoverYet() {
		return m.noCoverYet();
	},
	get emptyLibrary() {
		return m.emptyLibrary();
	},
	get createTile() {
		return m.createNewComic();
	},
	readComic: (title: string) => m.readComic({ title }),
	editComic: (title: string) => m.editComic({ title }),
	panelCount: (count: number) => (count === 1 ? m.panelCountOne() : m.panelCount({ count })),
} as const;

/** The meta line of a card (REQ-295-1). */
export function metaLine(comic: Comic): string {
	return [styleName(comic.style), LANDING_COPY.panelCount(comic.panels.length)].join(' · ');
}
