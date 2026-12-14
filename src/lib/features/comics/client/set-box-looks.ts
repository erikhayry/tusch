import type { SetBoxLooksValues } from '../contracts/setBoxLooks';
import { comicCommands, expectCommitted, type ComicCommands } from './comic-commands';

/** Client command for the box looks form. */
export function setBoxLooks(
	{ comicId, boxLooks }: SetBoxLooksValues,
	commands: Pick<ComicCommands, 'setBoxLooks'> = comicCommands,
): void {
	expectCommitted(commands.setBoxLooks(comicId, boxLooks));
}
