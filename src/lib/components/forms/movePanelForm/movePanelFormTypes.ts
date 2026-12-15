import { z } from 'zod';

export const MovePanelFormPropsSchema = z.object({
	comicId: z.string(),
	panelId: z.string(),
	/** The panel's number in the comic, which its select and button are named by. */
	number: z.number().int(),
	/** Every place the panel can go: the value is the destination's code, the label its copy. */
	destinations: z.array(z.object({ value: z.string(), label: z.string() })),
});

export type MovePanelFormProps = z.infer<typeof MovePanelFormPropsSchema>;
