import {
	comicCommands,
	expectCommitted,
	type ComicCommands,
} from '#lib/features/comics/client/comic-commands.ts';
import { withGroupOf } from '#lib/features/comics/client/comic-selectors.ts';
import { ComicStyleEnum, type Character, type Comic } from '#lib/types/index.ts';
import { generateId } from '#lib/utils/id.ts';
import type { CreateWrittenComicValues } from '../contracts/createWrittenComic';

/**
 * The earlier comic's characters for a new one (REQ-581-2): the same names and looks under new
 * ids, and no images, since the images belong to the earlier comic's panels.
 */
function carryCharacters(source: Comic | undefined): Character[] {
	return (source?.characters ?? []).map(({ name, description, look }) => ({
		id: generateId(),
		name,
		description,
		look,
		images: [],
	}));
}

/**
 * Stores a comic the user wrote (REQ-494): no panels, no AI. A comic written from an earlier one
 * (REQ-581) starts with that one's characters and joins its group. Returns it so the caller can
 * open its page.
 */
export function createWrittenComic(
	{ title, style, customStyle, imageFormat }: CreateWrittenComicValues,
	source: Comic | undefined,
	commands: Pick<ComicCommands, 'addComic'> = comicCommands,
): Comic {
	const comic: Comic = withGroupOf(
		{
			id: generateId(),
			title,
			style,
			...(style === ComicStyleEnum.enum.custom ? { customStyle } : {}),
			imageFormat,
			written: true,
			panels: [],
			characters: carryCharacters(source),
		},
		source,
	);
	expectCommitted(commands.addComic(comic));

	return comic;
}
