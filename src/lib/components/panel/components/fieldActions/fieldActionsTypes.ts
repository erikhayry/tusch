import { EditValuesSchema } from '#lib/utils/db/dbTypes.ts';
import { z } from 'zod';

const LabelSchema = z.function({
	input: [
		z.object({
			number: z.number(),
		}),
	],
	output: z.string(),
});

export const FieldActionsPropsSchema = z.object({
	values: EditValuesSchema,
	editActionLabel: LabelSchema,
	saveActionLabel: LabelSchema,
	removeActionLabel: LabelSchema,
	visibleText: z.string(),
	/** The id of the list's heading, where focus goes when the last item is removed. */
	listId: z.string(),
});

export type FieldActionsProps = z.infer<typeof FieldActionsPropsSchema>;
