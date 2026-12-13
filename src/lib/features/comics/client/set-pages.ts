import type { SetPagesValues } from '../contracts/setPages';
import { comicCommands, expectCommitted, type ComicCommands } from './comic-commands';

/** Client command for the pages form: stores each page's layout in the comic. */
export function setPages(
	{ comicId, layouts }: SetPagesValues,
	commands: Pick<ComicCommands, 'setPages'> = comicCommands,
): void {
	expectCommitted(
		commands.setPages(
			comicId,
			layouts.map((layout) => ({ layout })),
		),
	);
}
