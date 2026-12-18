// Series: comics made from each other share a group, keyed by the first comic's id (REQ-533).
// Pure, so the Library and the episode commands share one rule.
import { Struct } from 'effect';
import type { CharacterPrompt, PanelPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { Comic } from '#lib/types/comic.ts';

/** The comic's group: the first comic's id, or its own when it started none. */
export const groupKeyOf = (comic: Comic) => comic.groupId ?? comic.id;

/** One place on the Library's shelf: a comic, or a series of two or more. */
export type ShelfEntry =
	| { readonly _tag: 'Single'; readonly comic: Comic }
	| { readonly _tag: 'Series'; readonly key: string; readonly comics: ReadonlyArray<Comic> };

/**
 * The library as the shelf shows it, in the order the comics were made: a series sits where
 * its first comic is, with its episodes in order. A group left with one comic is a single, so
 * deleting a series' first comic keeps the rest together under the next (REQ-533-4, 533-5).
 */
export function shelfOf(comics: ReadonlyArray<Comic>): ReadonlyArray<ShelfEntry> {
	const members = new Map<string, Comic[]>();
	for (const comic of comics) {
		const key = groupKeyOf(comic);
		members.set(key, [...(members.get(key) ?? []), comic]);
	}
	const shown = new Set<string>();
	return comics.flatMap((comic): ReadonlyArray<ShelfEntry> => {
		const key = groupKeyOf(comic);
		const group = members.get(key) ?? [comic];
		if (group.length < 2) {
			return [{ _tag: 'Single', comic }];
		}
		if (shown.has(key)) {
			return [];
		}
		shown.add(key);
		return [{ _tag: 'Series', key, comics: group }];
	});
}

/** The series a comic is in, or none when it stands alone. */
export const seriesOf = (comics: ReadonlyArray<Comic>, comicId: string) =>
	shelfOf(comics).find(
		(entry): entry is Extract<ShelfEntry, { _tag: 'Series' }> =>
			entry._tag === 'Series' && entry.comics.some(({ id }) => id === comicId),
	);

/** The earlier comic's characters, as a new episode starts with them: no images (REQ-581-2). */
export const episodeCharacters = (earlier: Comic): ReadonlyArray<CharacterPrompt> =>
	earlier.characters.map((character) => Struct.omit(character, ['images']));

/** The earlier comic's panels, sent when the story continues from them (REQ-499-4). */
export const episodePanels = (earlier: Comic): ReadonlyArray<PanelPrompt> =>
	earlier.panels.map((panel) => ({
		...Struct.omit(panel, ['image', 'imageCropIds', 'previousImage']),
		hasImage: panel.image !== undefined,
	}));
