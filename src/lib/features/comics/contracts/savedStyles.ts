import { readString } from '#lib/forms/form-data.ts';
import z from 'zod';
import { CustomStyleSchema } from './createComic';
import { StyleNameSchema } from './generateStyle';

/** Hidden fields of the "Save style" form: the generated name, description and picture (base64). */
export const SAVE_STYLE_NAME_VALUE_KEY = 'styleName';
export const SAVE_STYLE_DESCRIPTION_VALUE_KEY = 'styleDescription';
export const SAVE_STYLE_PICTURE_VALUE_KEY = 'stylePicture';
/** Hidden field of the "Delete style" form: the saved style's id. */
export const DELETE_STYLE_ID_VALUE_KEY = 'savedStyleId';

/** A saved style needs its name and description; its picture is optional (REQ-602-6). */
export const SaveStyleValuesSchema = z.object({
	name: StyleNameSchema,
	description: CustomStyleSchema,
	picture: z.optional(z.string().min(1)),
});
export type SaveStyleValues = z.output<typeof SaveStyleValuesSchema>;

export function decodeSaveStyleValues(formData: FormData) {
	return {
		name: readString(formData, SAVE_STYLE_NAME_VALUE_KEY) ?? '',
		description: readString(formData, SAVE_STYLE_DESCRIPTION_VALUE_KEY) ?? '',
		picture: readString(formData, SAVE_STYLE_PICTURE_VALUE_KEY) || undefined,
	};
}

export function getSaveStyleValues(formData: FormData) {
	return SaveStyleValuesSchema.safeParse(decodeSaveStyleValues(formData));
}

export const DeleteStyleValuesSchema = z.object({ id: z.string().min(1) });
export type DeleteStyleValues = z.output<typeof DeleteStyleValuesSchema>;

export function getDeleteStyleValues(formData: FormData) {
	return DeleteStyleValuesSchema.safeParse({
		id: readString(formData, DELETE_STYLE_ID_VALUE_KEY) ?? '',
	});
}
