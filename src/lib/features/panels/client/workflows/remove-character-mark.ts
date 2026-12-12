import type { ComicCommands } from '#lib/features/comics/client/comic-commands.ts';
import {
	runAssetWorkflow,
	type AssetWorkflowDeps,
	type WorkflowResult,
} from '#lib/features/comics/client/workflows/asset-workflow.ts';
import type { RemoveCharacterMarkValues } from '../../contracts/removeCharacterMark';

export interface RemoveCharacterMarkDeps extends AssetWorkflowDeps {
	commands: Pick<ComicCommands, 'removeCharacterMark'>;
}

/**
 * Removes a character from one panel. The commit makes the dropped crops unreferenced, so the
 * asset workflow deletes their files.
 */
export function removeCharacterMark(
	deps: RemoveCharacterMarkDeps,
	{ comicId, panelId, characterId }: RemoveCharacterMarkValues,
): Promise<WorkflowResult> {
	return runAssetWorkflow(deps, () =>
		Promise.resolve(() => deps.commands.removeCharacterMark(comicId, panelId, characterId)),
	);
}
