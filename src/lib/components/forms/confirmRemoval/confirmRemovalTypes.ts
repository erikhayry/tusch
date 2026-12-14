import { z } from 'zod';

export const ConfirmRemovalPropsSchema = z.object({
	label: z.string(),
	formId: z.string(),
	iconOnly: z.boolean().optional(),
	danger: z.boolean().optional(),
	open: z.boolean().optional(),
	/** Marks the trigger as one of a list's removal buttons (`DeleteItemForm`'s `listId`). */
	listId: z.string().optional(),
});

export type ConfirmRemovalProps = z.infer<typeof ConfirmRemovalPropsSchema>;
