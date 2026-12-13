import { z } from 'zod';

export const ConfirmRemovalPropsSchema = z.object({
	label: z.string(),
	formId: z.string(),
	iconOnly: z.boolean().optional(),
	danger: z.boolean().optional(),
	open: z.boolean().optional(),
});

export type ConfirmRemovalProps = z.infer<typeof ConfirmRemovalPropsSchema>;
