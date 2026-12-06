import { m } from '#lib/paraglide/messages.js';
import type { ImageFormat } from '#lib/types/index.ts';

/** The copy for each image format choice, shared by the create form and Comic settings. */
export const IMAGE_FORMAT_LABELS: Record<ImageFormat, () => string> = {
	both: () => m.imageFormatBoth(),
	portrait: () => m.imageFormatPortrait(),
	landscape: () => m.imageFormatLandscape(),
};
