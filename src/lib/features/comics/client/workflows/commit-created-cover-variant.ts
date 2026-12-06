import type { CreateCoverImageResult } from '#lib/features/comics/contracts/createCoverImage.ts';
import type { PanelImageAsset } from '#lib/types/index.ts';
import { storedVariants } from '#lib/types/image-variants.ts';
import { CommandFailureCodes, type ComicCommands } from '../comic-commands';
import { getComic } from '../comic-selectors';
import {
	base64ImageToBlob,
	runAssetWorkflow,
	type AssetWorkflowDeps,
	type WorkflowResult,
} from './asset-workflow';

export interface CreatedCoverVariantDeps extends AssetWorkflowDeps {
	commands: Pick<ComicCommands, 'setCoverVariant'>;
}

/**
 * Stores the one variant a "create missing variant" request made, next to the variant the
 * cover already has (REQ-280-1). Unlike a new cover, it makes no restore point.
 */
export function commitCreatedCoverVariant(
	deps: CreatedCoverVariantDeps,
	{ comicId, image }: Pick<CreateCoverImageResult, 'comicId' | 'image'>,
): Promise<WorkflowResult> {
	return runAssetWorkflow(deps, async (stage) => {
		if (!getComic(deps.store.comics, comicId)) {
			return {
				ok: false,
				code: CommandFailureCodes['comic-not-found'],
				message: `Comic ${comicId} not found`,
			};
		}

		const created = storedVariants(image)[0];
		if (!created) {
			return {
				ok: false,
				code: CommandFailureCodes['image-not-found'],
				message: `Comic ${comicId} has no cover to add a variant to`,
			};
		}

		const asset: PanelImageAsset = {
			src: await stage(base64ImageToBlob(created.asset.src)),
			width: created.asset.width,
			height: created.asset.height,
		};

		return () => deps.commands.setCoverVariant(comicId, created.variant, asset);
	});
}
