import type { SubmissionProgress } from '#lib/forms/enhance-action.ts';
import { tick } from 'svelte';

type ProgressDialogOptions = {
	/** The button that started the submission; focus goes back to it when the dialog closes. */
	starter: () => HTMLElement | undefined;
	/** Used when the starter has been removed, e.g. the panel's heading (REQ-301-2). */
	fallback?: (starter: HTMLElement | undefined) => HTMLElement | undefined;
};

/**
 * The state behind a form's progress dialog (REQ-301-1, REQ-375-1): it opens when a
 * submission starts, hands the abort function to Cancel, and returns focus when it closes.
 */
export function createProgressDialog(options: ProgressDialogOptions) {
	let generation = $state<{ startedAt: number } | undefined>();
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
			generation = { startedAt: Date.now() };
		},
		end() {
			abortRequest = undefined;
			generation = undefined;
			void restoreFocus();
		},
	};

	return {
		progress,
		/** Undefined while no request runs, so the dialog is closed. */
		get generation() {
			return generation;
		},
		cancel() {
			abortRequest?.();
		},
	};
}
