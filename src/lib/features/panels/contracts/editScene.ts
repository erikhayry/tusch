import { readString } from '#lib/forms/form-data.ts';
import { m } from '#lib/paraglide/messages.js';
import { z, type ZodSafeParseResult } from 'zod';

/** Browser-only: the scene is saved when the form is submitted, with no server action (REQ-524-5). */
export const SCENE_VALUE_KEY = 'scene' as const;

export const EditSceneValuesSchema = z.object({
	comicId: z.string().min(1),
	panelId: z.string().min(1),
	[SCENE_VALUE_KEY]: z
		.string()
		.trim()
		.min(1, { error: () => m.writtenPanelSceneRequired() }),
});
export type EditSceneValues = z.output<typeof EditSceneValuesSchema>;

export function decodeEditSceneValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		panelId: readString(formData, 'panelId'),
		[SCENE_VALUE_KEY]: readString(formData, SCENE_VALUE_KEY),
	};
}

export function getEditSceneValues(formData: FormData): ZodSafeParseResult<EditSceneValues> {
	return EditSceneValuesSchema.safeParse(decodeEditSceneValues(formData));
}
