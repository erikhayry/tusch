import { RestoreCoverValuesSchema } from '#lib/features/comics/contracts/restoreCover.ts';
import { z } from 'zod';

export const RestoreCoverFormPropsSchema = RestoreCoverValuesSchema.extend({
	onSuccess: z.function({ input: [], output: z.void() }).optional(),
});
export type RestoreCoverFormProps = z.infer<typeof RestoreCoverFormPropsSchema>;
