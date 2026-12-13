import { z } from 'zod';

/** A generation that failed: the dialog shows it in place of the progress (REQ-447-1). */
export const ProgressFailureSchema = z.object({
	title: z.string(),
	message: z.string(),
	/** The technical message, collapsed behind "Show details" (REQ-185-2). */
	details: z.string().optional(),
});
export type ProgressFailure = z.infer<typeof ProgressFailureSchema>;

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
	failure: ProgressFailureSchema.optional(),
	onRetry: z.function({ input: [], output: z.void() }),
	onDismiss: z.function({ input: [], output: z.void() }),
});

/** The optional subtitle is a snippet, so its separators can stay out of the accessible name. */
export type ProgressDialogProps = z.infer<typeof ProgressDialogPropsSchema>;
