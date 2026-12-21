import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';

/**
 * On a phone the Redraw box is a sheet over the bottom of the screen, so as it opens the page
 * scrolls the stage's frame up to just below the header and tabs: the image stays in view
 * above the sheet (docs/v2/ux-proposal.md, "Narrow screens"). The box is drawn in the top
 * layer, so the stage is found by the button that controls it (#802). On a wide screen the box
 * opens beside the page and nothing moves.
 */
export const RevealStage = Mount.make('RevealStage', {}, (node: HTMLElement) =>
	Effect.sync(() => {
		if (getComputedStyle(node).position === 'fixed') {
			node.ownerDocument
				.querySelector(`[aria-controls="${node.id}"]`)
				?.closest('section')
				?.querySelector('[tabindex="-1"]')
				?.scrollIntoView({ block: 'start' });
		}
		return Component.noop;
	}),
);
