import type { SubmissionProgress } from '#lib/forms/enhance-action.ts';
import { tick } from 'svelte';
import type { ProgressFailure } from './progressDialogTypes';

type ProgressDialogOptions = {
	/** The button that started the submission; focus goes back to it when the dialog closes. */
	starter: () => HTMLElement | undefined;
	/** Used when the starter has been removed, e.g. the panel's heading (REQ-301-2). */
	fallback?: (starter: HTMLElement | undefined) => HTMLElement | undefined;
	/** The dialog's title when the generation fails, e.g. "Couldn't generate the image" (REQ-447-1). */
	failureTitle: () => string;
};

/**
 * The state behind a form's progress dialog (REQ-301-1, REQ-375-1): it opens when a
 * submission starts, hands the abort function to Cancel, and returns focus when it closes.
 * A failed generation keeps it open with the error (REQ-447-1); Try again sends the form again.
 */
export function createProgressDialog(options: ProgressDialogOptions) {
	let generation = $state<{ startedAt: number } | undefined>();
	let failure = $state<ProgressFailure | undefined>();
	let abortRequest: (() => void) | undefined;
	let starter: HTMLElement | undefined;
	let fallback: HTMLElement | undefined;

	async function restoreFocus() {
		// Wait until the dialog has closed: an inert page can't take focus.
		await tick();
		(starter?.isConnected ? starter : fallback)?.focus();
	}

	const progress: SubmissionProgress = {
		start(abort) {
			abortRequest = abort;
			starter = options.starter();
			// Looked up now, while the form is still on the page.
			fallback = options.fallback?.(starter);
			// Cleared here, not when Try again is pressed: a request that never starts (say, the
			// form is cancelled) keeps the error on screen rather than closing the dialog.
			failure = undefined;
			generation = { startedAt: Date.now() };
		},
		fail(shown) {
			failure = { title: options.failureTitle(), message: shown.message, details: shown.details };
		},
		end() {
			abortRequest = undefined;
			generation = undefined;
			// Focus stays in the dialog while an error shows: Try again or Close takes it next.
			if (failure === undefined) {
				void restoreFocus();
			}
		},
	};

	return {
		progress,
		/** Undefined while no request runs, so the dialog is closed. */
		get generation() {
			return generation;
		},
		/** Set once a generation failed and the user hasn't closed the dialog yet. */
		get failure() {
			return failure;
		},
		get open() {
			return generation !== undefined || failure !== undefined;
		},
		cancel() {
			abortRequest?.();
		},
		/**
		 * Sends the form that started the generation again, with what the user had entered. The
		 * starter may be a field (the add-panel popup's instruction), so it's the form it sits in.
		 */
		retry() {
			starter
				?.closest('form')
				?.requestSubmit(starter instanceof HTMLButtonElement ? starter : undefined);
		},
		/** Closes the error and gives focus back to the button that started the generation. */
		dismiss() {
			failure = undefined;
			void restoreFocus();
		},
	};
}
