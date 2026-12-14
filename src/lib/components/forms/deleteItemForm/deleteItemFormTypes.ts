import { DeleteValuesSchema } from '#lib/utils/db/dbTypes.ts';
import { z } from 'zod';

export const DeleteItemFormPropsSchema = z.object({
	label: z.string(),
	/** Icon only: `label` becomes the accessible name (aria-label), no text is shown. */
	iconOnly: z.boolean().optional(),
	/** Text button in the danger colour (`destructive`), for removing content. */
	danger: z.boolean().optional(),
	values: DeleteValuesSchema,
	/**
	 * The id of the heading that names the list this item is in. Removing the item takes its
	 * button away, so focus moves to the same button on the item that took its place, else on
	 * the one before it, else to that heading (which needs `tabindex="-1"`).
	 */
	listId: z.string().optional(),
	onSuccess: z.function({ input: [], output: z.void() }).optional(),
});

export type DeleteItemFormProps = z.infer<typeof DeleteItemFormPropsSchema>;
