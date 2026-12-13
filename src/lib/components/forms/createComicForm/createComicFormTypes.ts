import { ComicSchema } from '#lib/types/index.ts';
import { z } from 'zod';

/** The earlier comic a new one starts from; left out for a plain new comic (REQ-499). */
export const CreateComicFormPropsSchema = z.object({
	source: ComicSchema.optional(),
});

export type CreateComicFormProps = z.infer<typeof CreateComicFormPropsSchema>;
