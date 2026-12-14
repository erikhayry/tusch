import { BoxLooksSchema } from '#lib/types/index.ts';
import { z } from 'zod';

export const BoxLooksFormPropsSchema = z.object({
	comicId: z.string(),
	boxLooks: BoxLooksSchema,
});

export type BoxLooksFormProps = z.infer<typeof BoxLooksFormPropsSchema>;
