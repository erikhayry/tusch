import type { SubmitFunction } from '$app/forms';
import { globalError } from '#lib/utils/states/error.svelte.ts';
import type { ZodSafeParseResult } from 'zod';

/**
 * For commands that need no server at all (browser-only state): validate, run the
 * command and cancel the request. A sync command runs before this returns, so a reload
 * right after Save can't lose the change. An async command (e.g. one that writes files
 * to OPFS, REQ-493) runs to completion without a request; a second submit while it runs
 * is ignored, as in `enhanceClientCommand`.
 */
export function enhanceLocalCommand<T>(
	decode: (formData: FormData) => ZodSafeParseResult<T>,
	command: (value: T) => void | Promise<void>,
	{ onStart, onSuccess }: { onStart?: () => void; onSuccess?: () => void } = {},
): SubmitFunction {
	let inFlight = false;

	async function run(value: T) {
		try {
			await command(value);
			onSuccess?.();
		} catch (error) {
			globalError.set(error instanceof Error ? error.message : 'Command failed');
		} finally {
			inFlight = false;
		}
	}

	return ({ formData, cancel }) => {
		cancel();
		if (inFlight) {
			return;
		}
		globalError.reset();
		onStart?.();
		const decoded = decode(formData);
		if (!decoded.success) {
			globalError.set(decoded.error.issues.map((issue) => issue.message).join(' '));
			return;
		}
		inFlight = true;
		void run(decoded.data);
	};
}
