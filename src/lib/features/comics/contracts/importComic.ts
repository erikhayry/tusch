import { z, type ZodSafeParseResult } from 'zod';

/** The native file input's field name. The form posts nothing else (no route action, REQ-033). */
export const IMPORT_COMIC_FIELD = 'comicFile';

/** Why a chosen file was refused (REQ-493-3 to REQ-493-5). Nothing is saved for any of them. */
export const ImportFailureCodeSchema = z.enum(['not-comic-file', 'damaged-file', 'newer-version']);
export type ImportFailureCode = z.infer<typeof ImportFailureCodeSchema>;
/** Use these instead of string literals so a misspelt code fails to compile. */
export const ImportFailureCodes = ImportFailureCodeSchema.enum;

export const ImportComicValuesSchema = z.object({
	file: z.instanceof(File),
});
export type ImportComicValues = z.output<typeof ImportComicValuesSchema>;

export function getImportComicValues(formData: FormData): ZodSafeParseResult<ImportComicValues> {
	return ImportComicValuesSchema.safeParse({ file: formData.get(IMPORT_COMIC_FIELD) });
}
