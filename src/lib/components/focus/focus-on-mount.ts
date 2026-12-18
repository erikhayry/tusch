import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';

/**
 * Puts the cursor in a field as it appears, for a field the user asked for: the first run's
 * key step, or the composer it opens (docs/v2/ux-proposal.md, "First run and settings").
 */
export const FocusOnMount = Mount.make('FocusOnMount', {}, (node: HTMLElement) =>
	Effect.sync(() => {
		node.focus();
		return Component.noop;
	}),
);
