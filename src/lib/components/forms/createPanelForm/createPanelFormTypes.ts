import {
	CreatePanelValuesSchema,
	INSTRUCTION_VALUE_KEY,
} from '#lib/features/panels/contracts/createPanel.ts';
import { GLOBAL_INSTRUCTIONS_VALUE_KEY } from '#lib/features/settings/contracts/globalInstructions.ts';
import { z } from 'zod';

export const CreatePanelFormPropsSchema = z.object({
	label: z.string(),
	/** Icon only (the "+" between panels): `label` becomes the accessible name. Off shows `label` as text. */
	iconOnly: z.boolean().optional(),
	/** Added to the trigger's wrapper, so the caller can place it (the "+" between panel cards). */
	class: z.string().optional(),
	values: CreatePanelValuesSchema.omit({
		[GLOBAL_INSTRUCTIONS_VALUE_KEY]: true,
		[INSTRUCTION_VALUE_KEY]: true,
	}),
});

export type CreatePanelFormProps = z.infer<typeof CreatePanelFormPropsSchema>;
