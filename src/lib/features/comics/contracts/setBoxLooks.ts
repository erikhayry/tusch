import { CLIENT_ACTION_NAME } from '#lib/forms/action-names.ts';
import { readString } from '#lib/forms/form-data.ts';
import { BoxLooksSchema, HexColourSchema } from '#lib/types/index.ts';
import { z, type ZodSafeParseResult } from 'zod';

/** Client-only: the looks are saved in the browser after the no-op action succeeds. */
export const SET_BOX_LOOKS_ACTION = CLIENT_ACTION_NAME;

/** One select per box kind, posted under these names. */
export const CAPTION_LOOK_VALUE_KEY = 'captionLook';
export const SPEECH_LOOK_VALUE_KEY = 'speechLook';

/**
 * One colour code field per box kind (REQ-540-1). The field is only rendered while its
 * "Own colour" box is checked, so it is posted only then.
 */
export const CAPTION_COLOUR_VALUE_KEY = 'captionColour';
export const SPEECH_COLOUR_VALUE_KEY = 'speechColour';

export const SetBoxLooksValuesSchema = z.object({
	comicId: z.string().min(1),
	boxLooks: BoxLooksSchema,
});
export type SetBoxLooksValues = z.output<typeof SetBoxLooksValuesSchema>;

/** Typed or picked, a colour code is stored as upper-case `#RRGGBB`. */
export function normaliseColourCode(value: string | undefined): string | undefined {
	return value?.trim().toUpperCase();
}

export function isColourCode(value: string | undefined): boolean {
	return HexColourSchema.safeParse(normaliseColourCode(value)).success;
}

export function decodeSetBoxLooksValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		boxLooks: {
			caption: readString(formData, CAPTION_LOOK_VALUE_KEY),
			speech: readString(formData, SPEECH_LOOK_VALUE_KEY),
			captionColour: normaliseColourCode(readString(formData, CAPTION_COLOUR_VALUE_KEY)),
			speechColour: normaliseColourCode(readString(formData, SPEECH_COLOUR_VALUE_KEY)),
		},
	};
}

export function getSetBoxLooksValues(formData: FormData): ZodSafeParseResult<SetBoxLooksValues> {
	return SetBoxLooksValuesSchema.safeParse(decodeSetBoxLooksValues(formData));
}
