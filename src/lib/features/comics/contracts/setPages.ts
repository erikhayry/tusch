import { readString, readStrings } from '#lib/forms/form-data.ts';
import { PageLayoutEnum } from '#lib/types/index.ts';
import { z, type ZodSafeParseResult } from 'zod';

/** One select per page, all under this name, in page order. */
export const PAGE_LAYOUT_VALUE_KEY = 'layout';

/** Local-only: the layouts are saved in the browser, so the form has no action. */
export const SetPagesValuesSchema = z.object({
	comicId: z.string().min(1),
	layouts: z.array(PageLayoutEnum),
});
export type SetPagesValues = z.output<typeof SetPagesValuesSchema>;

export function decodeSetPagesValues(formData: FormData) {
	return {
		comicId: readString(formData, 'comicId'),
		layouts: readStrings(formData, PAGE_LAYOUT_VALUE_KEY),
	};
}

export function getSetPagesValues(formData: FormData): ZodSafeParseResult<SetPagesValues> {
	return SetPagesValuesSchema.safeParse(decodeSetPagesValues(formData));
}
