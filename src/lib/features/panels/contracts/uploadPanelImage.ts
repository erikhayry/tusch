import {
	UPLOAD_IMAGE_FIELD,
	UploadImageFileSchema,
} from '#lib/features/comics/contracts/uploadImage.ts';
import { readString } from '#lib/forms/form-data.ts';
import { z, type ZodSafeParseResult } from 'zod';

export const UploadPanelImageValuesSchema = z.object({
	comicId: z.string().min(1),
	panelId: z.string().min(1),
	file: UploadImageFileSchema,
});
export type UploadPanelImageValues = z.output<typeof UploadPanelImageValuesSchema>;

export function getUploadPanelImageValues(
	formData: FormData,
): ZodSafeParseResult<UploadPanelImageValues> {
	return UploadPanelImageValuesSchema.safeParse({
		comicId: readString(formData, 'comicId'),
		panelId: readString(formData, 'panelId'),
		file: formData.get(UPLOAD_IMAGE_FIELD),
	});
}
