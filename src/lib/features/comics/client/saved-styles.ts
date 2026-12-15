import { browser } from '$app/env';
import { STORAGE } from '#lib/utils/db/dbTypes.ts';
import z from 'zod';
import { CustomStyleSchema } from '../contracts/createComic';
import { StyleNameSchema } from '../contracts/generateStyle';

/** A style the user saved from a generated description; `picture` is an OPFS asset id. */
export const SavedStyleSchema = z.object({
	id: z.string().min(1),
	name: StyleNameSchema,
	description: CustomStyleSchema,
	picture: z.optional(z.string().min(1)),
});
export type SavedStyle = z.infer<typeof SavedStyleSchema>;

const SavedStylesSchema = z.array(SavedStyleSchema);

/** Corrupt or missing stored values read as no saved styles. */
export function readSavedStyles(): SavedStyle[] {
	if (!browser) {
		return [];
	}
	try {
		const stored = localStorage.getItem(STORAGE.SAVED_STYLES);
		const parsed = SavedStylesSchema.safeParse(JSON.parse(stored ?? '[]'));
		return parsed.success ? parsed.data : [];
	} catch {
		return [];
	}
}

export function writeSavedStyles(styles: readonly SavedStyle[]): void {
	localStorage.setItem(STORAGE.SAVED_STYLES, JSON.stringify(SavedStylesSchema.parse(styles)));
}
