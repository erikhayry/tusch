import { m } from '#lib/paraglide/messages.js';
import { ImageFormatEnum, type ImageFormat } from '#lib/types/index.ts';

const VARIANT_LABELS: Record<ImageFormat, () => string> = {
	both: () => m.generatingImageBoth(),
	portrait: () => m.generatingImagePortrait(),
	landscape: () => m.generatingImageLandscape(),
};

/** Names the variants a generation makes, for a progress dialog's subtitle (REQ-301-1, REQ-414-2). */
export function generatingVariantsLabel(format: ImageFormat | undefined): string {
	return VARIANT_LABELS[format ?? ImageFormatEnum.enum.both]();
}
