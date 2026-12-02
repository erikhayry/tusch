import { CLIENT_ACTION_NAME } from '#lib/forms/action-names.ts';
import { readString } from '#lib/forms/form-data.ts';
import { z, type ZodSafeParseResult } from 'zod';

/** Client-only: the title is saved in the browser after the no-op action succeeds. */
export const EDIT_COMIC_TITLE_ACTION = CLIENT_ACTION_NAME;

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
