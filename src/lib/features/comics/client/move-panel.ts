import type { MovePanelValues } from '../contracts/movePanel';
import { comicCommands, expectCommitted, type ComicCommands } from './comic-commands';

/** Client command for the move panel form: moves the panel to its chosen place (REQ-593). */
export function movePanel(
	{ comicId, panelId, destination }: MovePanelValues,
	commands: Pick<ComicCommands, 'movePanel'> = comicCommands,
): void {
	expectCommitted(commands.movePanel(comicId, panelId, destination));
}
