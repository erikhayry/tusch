import type { EditComicTitleValues } from '../contracts/editComicTitle';
import { comicCommands, expectCommitted, type ComicCommands } from './comic-commands';

/** Client command for the edit-title form. */
export function editComicTitle(
	{ comicId, title }: EditComicTitleValues,
	commands: Pick<ComicCommands, 'editTitle'> = comicCommands,
): void {
	expectCommitted(commands.editTitle(comicId, title));
}
