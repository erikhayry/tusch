import type { AddPageValues } from '../contracts/addPage';
import { comicCommands, expectCommitted, type ComicCommands } from './comic-commands';

/** Client command for the add page form: appends an empty page to the comic. */
export function addPage(
	{ comicId }: AddPageValues,
	commands: Pick<ComicCommands, 'addPage'> = comicCommands,
): void {
	expectCommitted(commands.addPage(comicId));
}
