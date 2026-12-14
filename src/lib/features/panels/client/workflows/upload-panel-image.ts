import { m } from '#lib/paraglide/messages.js';
import { stageUpload } from '#lib/features/comics/client/workflows/upload-image.ts';
import {
	CommandFailureCodes,
	type ComicCommands,
} from '#lib/features/comics/client/comic-commands.ts';
import { getPanel } from '#lib/features/comics/client/comic-selectors.ts';
import {
	runAssetWorkflow,
	type AssetWorkflowDeps,
	type WorkflowResult,
} from '#lib/features/comics/client/workflows/asset-workflow.ts';
import type { UploadPanelImageValues } from '../../contracts/uploadPanelImage.ts';
import type { ResponsivePanelImage } from '#lib/types/index.ts';

export interface UploadPanelImageDeps extends AssetWorkflowDeps {
	commands: Pick<ComicCommands, 'commitPanelImage'>;
}

/**
 * Replaces the panel's image with the user's file. The replaced image is kept as the one
 * restore point, as a generated replacement is (REQ-584-2).
 */
export function uploadPanelImage(
	deps: UploadPanelImageDeps,
	{ comicId, panelId, file }: UploadPanelImageValues,
): Promise<WorkflowResult> {
	return runAssetWorkflow(deps, async (stage) => {
		const panel = getPanel(deps.store.comics, comicId, panelId);
		if (!panel) {
			return {
				ok: false,
				code: CommandFailureCodes['panel-not-found'],
				message: `Panel ${panelId} not found`,
			};
		}

		const variants = await stageUpload(stage, file);
		if (!variants) {
			return {
				ok: false,
				code: CommandFailureCodes['invalid-image'],
				message: m.attachPhotoInvalid(),
			};
		}

		const image: ResponsivePanelImage = { alt: panel.visualDescription, ...variants };
		// No crops are passed: the commit leaves the panel's character images as they are.
		return () => deps.commands.commitPanelImage(comicId, panelId, image, []);
	});
}
