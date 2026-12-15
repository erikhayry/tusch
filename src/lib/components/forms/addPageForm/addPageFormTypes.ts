import { z } from 'zod';

export const AddPageFormPropsSchema = z.object({
	comicId: z.string(),
});

export type AddPageFormProps = z.infer<typeof AddPageFormPropsSchema>;
