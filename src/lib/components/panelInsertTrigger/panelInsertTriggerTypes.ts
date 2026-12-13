import { z } from 'zod';

export const PanelInsertTriggerPropsSchema = z.object({
	/** The button's name; with `iconOnly` it is also the tooltip. */
	label: z.string(),
	/** Icon only (the "+" between panels). Off shows `label` as text. */
	iconOnly: z.boolean(),
});

export type PanelInsertTriggerProps = z.infer<typeof PanelInsertTriggerPropsSchema>;
