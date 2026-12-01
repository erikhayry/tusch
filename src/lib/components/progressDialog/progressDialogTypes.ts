import { z } from 'zod';

export const ProgressDialogPropsSchema = z.object({
	open: z.boolean(),
	/** When the request started, in ms since the epoch; the timer counts from it. */
	startedAt: z.number(),
	title: z.string(),
	/** The name of the progress bar, e.g. "Creating comic". */
	progressLabel: z.string(),
	note: z.string(),
	/** Read once by screen readers when the dialog opens; the timer stays out of it. */
	announcement: z.string(),
	onCancel: z.function({ input: [], output: z.void() }),
});

/** The optional subtitle is a snippet, so its separators can stay out of the accessible name. */
export type ProgressDialogProps = z.infer<typeof ProgressDialogPropsSchema>;
