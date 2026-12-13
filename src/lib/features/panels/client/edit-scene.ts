import {
	comicCommands,
	expectCommitted,
	type ComicCommands,
} from '#lib/features/comics/client/comic-commands.ts';
import type { EditSceneValues } from '../contracts/editScene';

/** Client command for the edit-scene form (REQ-524-5). */
export function editScene(
	{ comicId, panelId, scene }: EditSceneValues,
	commands: Pick<ComicCommands, 'editScene'> = comicCommands,
): void {
	expectCommitted(commands.editScene(comicId, panelId, scene));
}
