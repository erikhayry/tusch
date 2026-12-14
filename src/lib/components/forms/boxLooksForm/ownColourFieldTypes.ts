import { z } from 'zod';

export const OwnColourFieldPropsSchema = z.object({
	/** Base for the ids of the checkbox, the code field and their hint and error. */
	id: z.string(),
	/** The posted name of the code field, which is only rendered while the box is checked. */
	name: z.string(),
	label: z.string(),
	checked: z.boolean(),
	code: z.string(),
	error: z.optional(z.string()),
});

export type OwnColourFieldProps = z.infer<typeof OwnColourFieldPropsSchema>;
