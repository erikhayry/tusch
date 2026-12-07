// What the exploring robot checks in every state it reaches (REQ-383-1). Bombadil
// loads this file itself; steps/explore.ts starts it.
import { always, extract } from '@antithesishq/bombadil';
import type { State } from '@antithesishq/bombadil/browser';

// Bombadil's default clicking, typing, scrolling and navigation.
export { defaultActions } from '@antithesishq/bombadil/browser/defaults';
// Its default properties, except noHttpErrorCodes, which noErrorPages replaces, and
// noUnhandledPromiseRejections, which noUnhandledRejections replaces.
export {
	noConsoleErrors,
	noUncaughtExceptions,
} from '@antithesishq/bombadil/browser/defaults/properties';

// A form action that rejects input answers 400 with the page and the field error
// (REQ-201-1), also when the robot submits before the page hydrates. Any other error
// status on a page is a bug.
const REJECTED_INPUT = 400;

const pageStatus = extract((state: State) => {
	const entry = state.window.performance.getEntriesByType('navigation')[0];
	return entry instanceof PerformanceNavigationTiming ? entry.responseStatus : null;
});

/** No page answers with an error status, except a form rejecting input. */
export const noErrorPages = always(() => {
	const status = pageStatus.current ?? 0;
	return status < 400 || status === REJECTED_INPUT;
});

const fitsWidth = extract(
	(state: State) =>
		state.document.documentElement.scrollWidth <= state.document.documentElement.clientWidth,
);

/** No page scrolls sideways at the robot's 320 px width (REQ-040). */
export const noHorizontalScroll = always(() => fitsWidth.current);

// The robot's own Reload, Back and Forward leave the page, which can abort SvelteKit's
// import of a page module mid-flight (#415). SvelteKit owns that import, so the app can't
// catch it. That one rejection, in the state those actions reach, is the robot's doing.
const LEAVES_PAGE: readonly unknown[] = ['Reload', 'Back', 'Forward'];
const ABORTED_IMPORT = 'Failed to fetch dynamically imported module';

const rejections = extract((state: State) => ({
	leftPage: LEAVES_PAGE.includes(state.lastAction),
	errors: state.errors.uncaughtExceptions
		.map((e) => `${e.text} ${e.remote_object?.description ?? ''}`)
		.filter((text) => text.startsWith('Uncaught (in promise)')),
}));

/** No unhandled promise rejections, except an import aborted by the robot leaving the page. */
export const noUnhandledRejections = always(() => {
	const { leftPage, errors } = rejections.current;
	return errors.every((text) => leftPage && text.includes(ABORTED_IMPORT));
});
