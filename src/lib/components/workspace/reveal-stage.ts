import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';
import { revealSelected } from './canvas-mounts';

/**
 * On a phone the Redraw box is a sheet over the bottom of the screen, so as it opens the page
 * scrolls the stage's frame up to just below the header and tabs: the image stays in view
 * above the sheet (docs/v2/ux-proposal.md, "Narrow screens"). The box is drawn in the top
 * layer, so the stage is found by the button that controls it (#802). On a wide screen the box
 * opens beside the panel on the canvas, which brings that into view (#1004).
 */
const inFixed = (element: Element) => {
	for (let at = element.parentElement; at !== null; at = at.parentElement) {
		if (getComputedStyle(at).position === 'fixed') {
			return true;
		}
	}
	return false;
};

export const RevealStage = Mount.make('RevealStage', {}, (node: HTMLElement) =>
	Effect.sync(() => {
		if (getComputedStyle(node).position === 'fixed') {
			const image = node.ownerDocument
				.querySelector(`[aria-controls="${node.id}"]`)
				?.closest('section')
				?.querySelector('[tabindex="-1"]');
			// On a phone the image is in the selected panel's sheet, fixed above the bottom bar
			// (#810): scrolling the page can't bring it into view, and would move the canvas.
			if (image && !inFixed(image)) {
				image.scrollIntoView({ block: 'start' });
			}
		} else {
			revealSelected();
		}
		return Component.noop;
	}),
);
