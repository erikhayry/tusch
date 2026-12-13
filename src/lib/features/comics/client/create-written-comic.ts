import {
	comicCommands,
	expectCommitted,
	type ComicCommands,
} from '#lib/features/comics/client/comic-commands.ts';
import { ComicStyleEnum, type Comic } from '#lib/types/index.ts';
import { generateId } from '#lib/utils/id.ts';
import type { CreateWrittenComicValues } from '../contracts/createWrittenComic';

/**
 * Stores a comic the user wrote (REQ-494): no panels, no characters, no AI. Returns it so the
 * caller can open its page.
 */
export function createWrittenComic(
	{ title, style, customStyle, imageFormat }: CreateWrittenComicValues,
	commands: Pick<ComicCommands, 'addComic'> = comicCommands,
): Comic {
	const comic: Comic = {
		id: generateId(),
		title,
		style,
		...(style === ComicStyleEnum.enum.custom ? { customStyle } : {}),
		imageFormat,
		written: true,
		panels: [],
		characters: [],
	};
	expectCommitted(commands.addComic(comic));

	return comic;
}
