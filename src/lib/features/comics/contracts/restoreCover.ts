import { readString } from '#lib/forms/form-data.ts';
import { z, type ZodSafeParseResult } from 'zod';

/** Client-only: the cover is restored in the browser after the no-op action succeeds. */
export { CLIENT_ACTION_NAME as RESTORE_COVER_ACTION } from '#lib/forms/action-names.ts';

export const RestoreCoverValuesSchema = z.object({
	comicId: z.string().min(1),
});
export type RestoreCoverValues = z.output<typeof RestoreCoverValuesSchema>;

export function decodeRestoreCoverValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
	};
}

export function getRestoreCoverValues(formData: FormData): ZodSafeParseResult<RestoreCoverValues> {
	return RestoreCoverValuesSchema.safeParse(decodeRestoreCoverValues(formData));
}
