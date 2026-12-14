import { readString } from '#lib/forms/form-data.ts';
import { z, type ZodSafeParseResult } from 'zod';
import { UPLOAD_IMAGE_FIELD, UploadImageFileSchema } from './uploadImage.ts';

export const UploadCoverValuesSchema = z.object({
	comicId: z.string().min(1),
	file: UploadImageFileSchema,
});
export type UploadCoverValues = z.output<typeof UploadCoverValuesSchema>;

export function getUploadCoverValues(formData: FormData): ZodSafeParseResult<UploadCoverValues> {
	return UploadCoverValuesSchema.safeParse({
		comicId: readString(formData, 'comicId'),
		file: formData.get(UPLOAD_IMAGE_FIELD),
	});
}
