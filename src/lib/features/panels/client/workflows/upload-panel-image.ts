import { Effect } from 'effect';
import { ImageCrop, type Size } from '#lib/client/crop.ts';
import { setPanelImage } from '#lib/features/comics/client/comic-commands.ts';
import { runAssetWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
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
			const scaled = yield* (yield* ImageCrop).fit(file, (size) => LIMITS[variantOf(size)]);
			// Scaling keeps the shape, so the scaled picture has the variant the file had.
			const variant = variantOf(scaled);
			const src = yield* stage(scaled.blob);
			const image: ResponsivePanelImage = {
				alt: panel.visualDescription,
				[variant]: { src, width: scaled.width, height: scaled.height },
			};
			yield* setPanelImage(comicId, panelId, image, [], []);
			return variant;
		}),
	);
