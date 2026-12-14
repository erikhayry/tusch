import { UploadPanelImageValuesSchema } from '#lib/features/panels/contracts/uploadPanelImage.ts';
import { z } from 'zod';

export const UploadPanelImageFormPropsSchema = UploadPanelImageValuesSchema.omit({
	file: true,
}).extend({
	onSuccess: z.function({ input: [], output: z.void() }).optional(),
});
export type UploadPanelImageFormProps = z.infer<typeof UploadPanelImageFormPropsSchema>;
