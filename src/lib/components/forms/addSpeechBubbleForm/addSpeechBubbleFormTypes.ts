import { z } from 'zod';

export const AddSpeechBubbleFormPropsSchema = z.object({
	comicId: z.string().min(1),
	panelId: z.string().min(1),
	/** Who can say the line: the comic's characters, by id and name. */
	characters: z.array(z.object({ id: z.uuid(), name: z.string() })),
});

export type AddSpeechBubbleFormProps = z.infer<typeof AddSpeechBubbleFormPropsSchema>;
