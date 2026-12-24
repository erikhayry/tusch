import { Effect } from 'effect';
import { ImageCrop, type Size } from '#lib/client/crop.ts';
import { setPanelImage } from '#lib/features/comics/client/panel-image-commands.ts';
import {
	runAssetWorkflow,
	type Stage,
} from '#lib/features/comics/client/workflows/asset-workflow.ts';
import type { ImageVariant, ResponsivePanelImage } from '#lib/types/comic.ts';
import { findPanel } from './save-panel-image';

/** The largest image of each shape, as the AI makes them (REQ-584-6). */
const LIMITS: Record<ImageVariant, Size> = {
	portrait: { width: 1024, height: 1536 },
	landscape: { width: 1536, height: 1024 },
};

/** A taller picture is a portrait image; a square or wider one is a landscape image (REQ-584-1). */
const variantOf = ({ width, height }: Size): ImageVariant =>
	height > width ? 'portrait' : 'landscape';

/** The user's picture scaled down to the AI's sizes and staged, with the shape it has. */
export const stageUpload = Effect.fn('stageUpload')(function* (file: Blob, stage: Stage) {
	const scaled = yield* (yield* ImageCrop).fit(file, (size) => LIMITS[variantOf(size)]);
	// Scaling keeps the shape, so the scaled picture has the variant the file had.
	const src = yield* stage(scaled.blob);
	return {
		variant: variantOf(scaled),
		asset: { src, width: scaled.width, height: scaled.height },
	};
});

/**
 * Makes the user's own picture a panel's image (REQ-584): scaled down to the AI's sizes,
 * stored in OPFS and kept in one write, with the image it replaces as the one to restore. The
 * panel's scene describes it. Nothing is sent to the server, and no crops come from it, so
 * no head beside the lines is a crop of the image it replaced (REQ-584-4, REQ-584-5).
 */
export const uploadPanelImage = (comicId: string, panelId: string, file: Blob) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const { panel } = yield* findPanel(comicId, panelId);
			const { variant, asset } = yield* stageUpload(file, stage);
			const image: ResponsivePanelImage = { alt: panel.visualDescription, [variant]: asset };
			yield* setPanelImage(comicId, panelId, image, [], []);
			return variant;
		}),
	);
