import { z } from 'zod';
import { ComicBoxLooksSchema } from './boxLooks.ts';

/** A dialogue line as the viewer shows it: the speaker's name is resolved by the page. */
export const SpeechLineSchema = z.object({
	speaker: z.string().optional(),
	text: z.string(),
});

export const PanelBoxesPropsSchema = z.object({
	captions: z.array(z.string()),
	dialogue: z.array(SpeechLineSchema),
	/** Over the picture (top-left captions, bottom speech) rather than stacked below it. */
	overlay: z.boolean(),
	/** The look of the captions and of the speech bubbles (`boxLooks.ts`, REQ-498-1). */
	looks: ComicBoxLooksSchema,
});

export type PanelBoxesProps = z.infer<typeof PanelBoxesPropsSchema>;
