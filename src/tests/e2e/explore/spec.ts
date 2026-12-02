// What the exploring robot checks in every state it reaches (REQ-383-1). Bombadil
// loads this file itself; steps/explore.ts starts it.
import { always, extract } from '@antithesishq/bombadil';
import type { State } from '@antithesishq/bombadil/browser';

// No console errors, no HTTP error statuses, no uncaught exceptions, no unhandled
// promise rejections, and the default clicking and typing.
export * from '@antithesishq/bombadil/browser/defaults';

const fitsWidth = extract(
	(state: State) =>
		state.document.documentElement.scrollWidth <= state.document.documentElement.clientWidth,
);

/** No page scrolls sideways at the robot's 320 px width (REQ-040). */
export const noHorizontalScroll = always(() => fitsWidth.current);
