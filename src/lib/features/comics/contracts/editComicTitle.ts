import { readString } from '#lib/forms/form-data.ts';
import { z, type ZodSafeParseResult } from 'zod';

/**
 * Browser-only: the title is saved synchronously when the form is submitted, with no
 * server action, so a reload right after Save can't lose it.
 */
export const COMIC_TITLE_VALUE_KEY = 'title' as const;

// Trimmed before the check, so a title of only spaces counts as empty.
export const EditComicTitleValuesSchema = z.object({
	comicId: z.string().min(1),
	[COMIC_TITLE_VALUE_KEY]: z.string().trim().min(1),
});
export type EditComicTitleValues = z.output<typeof EditComicTitleValuesSchema>;

export function decodeEditComicTitleValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		[COMIC_TITLE_VALUE_KEY]: readString(formData, COMIC_TITLE_VALUE_KEY),
	};
}

export function getEditComicTitleValues(
	formData: FormData,
): ZodSafeParseResult<EditComicTitleValues> {
	return EditComicTitleValuesSchema.safeParse(decodeEditComicTitleValues(formData));
}
