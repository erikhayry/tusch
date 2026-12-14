import { scaleUpload } from '#lib/client/photo/scale-photo.ts';
import type { ImageVariant, PanelImageAsset } from '#lib/types/index.ts';
import type { Stage } from './asset-workflow';

/**
 * Stores an uploaded file as one asset of the shape it has. Undefined when the file is not a
 * usable image, before anything is staged. No character crops come with an upload: its
 * dialogue heads stay as they were (REQ-162-1).
 */
export async function stageUpload(
	stage: Stage,
	file: File,
): Promise<Partial<Record<ImageVariant, PanelImageAsset>> | undefined> {
	const scaled = await scaleUpload(file);
	if (!scaled) {
		return undefined;
	}

	const src = await stage(scaled.blob, 'webp');
	const asset: PanelImageAsset = {
		src,
		width: scaled.width,
		height: scaled.height,
		characters: [],
	};
	return { [scaled.variant]: asset };
}
