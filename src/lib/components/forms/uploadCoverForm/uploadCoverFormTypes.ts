import { UploadCoverValuesSchema } from '#lib/features/comics/contracts/uploadCover.ts';
import { z } from 'zod';

export const UploadCoverFormPropsSchema = UploadCoverValuesSchema.omit({ file: true }).extend({
	onSuccess: z.function({ input: [], output: z.void() }).optional(),
});
export type UploadCoverFormProps = z.infer<typeof UploadCoverFormPropsSchema>;
