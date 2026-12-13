import { generateId } from '#lib/utils/id.ts';
import {
	comicCommands,
	expectCommitted,
	type ComicCommands,
} from '#lib/features/comics/client/comic-commands.ts';
import type { AddCharacterValues } from '../contracts/addCharacter';

/** Client command for the add-character form: the character is kept as the user wrote it (REQ-494). */
export function addCharacter(
	{ comicId, name, look }: AddCharacterValues,
	commands: Pick<ComicCommands, 'addCharacter'> = comicCommands,
): void {
	expectCommitted(commands.addCharacter(comicId, { id: generateId(), name, look, images: [] }));
}
