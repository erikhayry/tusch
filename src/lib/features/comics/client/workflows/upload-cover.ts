import { m } from '#lib/paraglide/messages.js';
import type { ResponsivePanelImage } from '#lib/types/index.ts';
import { CommandFailureCodes } from '../comic-commands';
import { getComic } from '../comic-selectors';
import { runAssetWorkflow, type WorkflowResult } from './asset-workflow';
import type { CoverWorkflowDeps } from './commit-generated-cover';
import { stageUpload } from './upload-image';
import type { UploadCoverValues } from '../../contracts/uploadCover.ts';

/**
 * Replaces the cover with the user's file, keeping the cover it replaces as the restore
 * point (REQ-584-8). The cover is titled with the comic's title, as a generated one is.
 */
export function uploadCover(
	deps: CoverWorkflowDeps,
	{ comicId, file }: UploadCoverValues,
): Promise<WorkflowResult> {
	return runAssetWorkflow(deps, async (stage) => {
		const comic = getComic(deps.store.comics, comicId);
		if (!comic) {
			return {
				ok: false,
				code: CommandFailureCodes['comic-not-found'],
				message: `Comic ${comicId} not found`,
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

		const cover: ResponsivePanelImage = { alt: comic.title, ...variants };
		return () => deps.commands.replaceCover(comicId, cover);
	});
}
