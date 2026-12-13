import { z } from 'zod';

export const AddWrittenPanelFormPropsSchema = z.object({
	comicId: z.string().min(1),
	/** The number of panels the new one goes after; 0 puts it first. */
	index: z.number().int().min(0),
	label: z.string(),
	/** Icon only (the "+" between panels). Off shows `label` as text. */
	iconOnly: z.boolean().optional(),
	/** Added to the trigger's wrapper, so the caller can place it (the "+" between panel cards). */
	class: z.string().optional(),
});

export type AddWrittenPanelFormProps = z.infer<typeof AddWrittenPanelFormPropsSchema>;
