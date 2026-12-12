import { RemoveCharacterMarkValuesSchema } from '#lib/features/panels/contracts/removeCharacterMark.ts';
import { z } from 'zod';

export const RemoveCharacterMarkFormPropsSchema = RemoveCharacterMarkValuesSchema.extend({
	label: z.string(),
	onSuccess: z.function({ input: [], output: z.void() }).optional(),
});

export type RemoveCharacterMarkFormProps = z.infer<typeof RemoveCharacterMarkFormPropsSchema>;
