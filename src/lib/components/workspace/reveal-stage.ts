import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';

/**
 * On a phone the Generate drawer is a sheet over the bottom of the screen, so as it opens the
 * page scrolls the stage's frame up to just below the header and tabs: the image stays in
 * view above the sheet (docs/v2/ux-proposal.md, "Narrow screens"). On a wide screen the
 * drawer sits in the page and nothing moves.
 */
export const RevealStage = Mount.make('RevealStage', {}, (node: HTMLElement) =>
	Effect.sync(() => {
		if (getComputedStyle(node).position === 'fixed') {
			node.closest('section')?.querySelector('[tabindex="-1"]')?.scrollIntoView({ block: 'start' });
		}
		return Component.noop;
	}),
);
