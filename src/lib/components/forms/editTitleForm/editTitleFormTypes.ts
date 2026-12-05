import { z } from 'zod';

export const EditTitleFormPropsSchema = z.object({
	comicId: z.string().min(1),
	/** The stored title, as typed; the heading shows it trimmed. */
	title: z.string(),
});

export type EditTitleFormProps = z.infer<typeof EditTitleFormPropsSchema>;
