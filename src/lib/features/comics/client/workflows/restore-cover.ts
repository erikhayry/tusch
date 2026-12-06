import type { ComicCommands } from '../comic-commands';
import { runAssetWorkflow, type AssetWorkflowDeps, type WorkflowResult } from './asset-workflow';
import type { RestoreCoverValues } from '../../contracts/restoreCover';

export interface RestoreCoverDeps extends AssetWorkflowDeps {
	commands: Pick<ComicCommands, 'restoreCover'>;
}

/**
 * Restores the kept previous cover. Going through the asset workflow deletes the replaced
 * cover's files once nothing references them (REQ-025).
 */
export function restoreCover(
	deps: RestoreCoverDeps,
	{ comicId }: RestoreCoverValues,
): Promise<WorkflowResult> {
	return runAssetWorkflow(
		deps,
		// Nothing to stage: the restore only moves metadata and frees assets.
		() => Promise.resolve(() => deps.commands.restoreCover(comicId)),
	);
}
