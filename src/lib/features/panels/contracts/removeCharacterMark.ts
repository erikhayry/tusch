import { readString } from '#lib/forms/form-data.ts';
import { z, type ZodSafeParseResult } from 'zod';

/** Client-only: the mark is removed in the browser after the no-op action succeeds. */
export { CLIENT_ACTION_NAME as REMOVE_CHARACTER_MARK_ACTION } from '#lib/forms/action-names.ts';

export const RemoveCharacterMarkValuesSchema = z.object({
	comicId: z.string().min(1),
	panelId: z.string().min(1),
	characterId: z.string().min(1),
});
export type RemoveCharacterMarkValues = z.output<typeof RemoveCharacterMarkValuesSchema>;

export function decodeRemoveCharacterMarkValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		panelId: readString(formData, 'panelId'),
		characterId: readString(formData, 'characterId'),
	};
}

export function getRemoveCharacterMarkValues(
	formData: FormData,
): ZodSafeParseResult<RemoveCharacterMarkValues> {
	return RemoveCharacterMarkValuesSchema.safeParse(decodeRemoveCharacterMarkValues(formData));
}
