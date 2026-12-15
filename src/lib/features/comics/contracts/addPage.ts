import { readString } from '#lib/forms/form-data.ts';
import { z, type ZodSafeParseResult } from 'zod';

export const AddPageValuesSchema = z.object({
	comicId: z.string().min(1),
});
export type AddPageValues = z.output<typeof AddPageValuesSchema>;

export function getAddPageValues(formData: FormData): ZodSafeParseResult<AddPageValues> {
	return AddPageValuesSchema.safeParse({ comicId: readString(formData, 'comicId') });
}
