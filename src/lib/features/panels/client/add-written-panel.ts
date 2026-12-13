import {
	comicCommands,
	expectCommitted,
	type ComicCommands,
} from '#lib/features/comics/client/comic-commands.ts';
import type { Panel } from '#lib/types/index.ts';
import { generateId } from '#lib/utils/id.ts';
import type { AddWrittenPanelValues } from '../contracts/addWrittenPanel';

/**
 * Client command for the add-written-panel form (REQ-524-2). The panel has what the user
 * wrote and nothing the AI would add: no time, season, year or place.
 */
export function addWrittenPanel(
	{ comicId, index, scene }: AddWrittenPanelValues,
	commands: Pick<ComicCommands, 'insertPanel'> = comicCommands,
): void {
	const panel: Panel = {
		id: generateId(),
		editorialTitle: '',
		visualDescription: scene,
		captions: [],
		dialogue: [],
	};
	expectCommitted(commands.insertPanel(comicId, panel, index));
}
