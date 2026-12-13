import { readInteger, readString } from '#lib/forms/form-data.ts';
import { m } from '#lib/paraglide/messages.js';
import { z, type ZodSafeParseResult } from 'zod';

/**
 * Browser-only: a panel the user wrote is saved synchronously when the form is submitted,
 * with no server action (REQ-524-2).
 */
export const WRITTEN_SCENE_VALUE_KEY = 'scene' as const;

// Messages are read when a value is checked, not when this module loads (the locale can change).
export const AddWrittenPanelValuesSchema = z.object({
	comicId: z.string().min(1),
	/** The number of panels the new one goes after; 0 puts it first. */
	index: z.number().int().min(0),
	[WRITTEN_SCENE_VALUE_KEY]: z
		.string()
		.trim()
		.min(1, { error: () => m.writtenPanelSceneRequired() }),
});
export type AddWrittenPanelValues = z.output<typeof AddWrittenPanelValuesSchema>;

export function decodeAddWrittenPanelValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		index: readInteger(formData, 'index'),
		[WRITTEN_SCENE_VALUE_KEY]: readString(formData, WRITTEN_SCENE_VALUE_KEY),
	};
}

export function getAddWrittenPanelValues(
	formData: FormData,
): ZodSafeParseResult<AddWrittenPanelValues> {
	return AddWrittenPanelValuesSchema.safeParse(decodeAddWrittenPanelValues(formData));
}
