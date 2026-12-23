import { deletePanel } from '#lib/features/comics/client/panel-commands.ts';
import { runAssetWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';

/** Deletes a panel, then the image and crop files no comic refers to any more (REQ-323-5). */
export const deletePanelFiles = (comicId: string, panelId: string) =>
	runAssetWorkflow(() => deletePanel(comicId, panelId));
