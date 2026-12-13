// What the exploring robot checks in every state it reaches (REQ-383-1). Bombadil
// loads this file itself; steps/explore.ts starts it.
import { always, extract } from '@antithesishq/bombadil';
import type { State } from '@antithesishq/bombadil/browser';

// Bombadil's default clicking, typing, scrolling and navigation.
export { defaultActions } from '@antithesishq/bombadil/browser/defaults';
// Its default properties, except noHttpErrorCodes (replaced by noErrorPages),
// noUnhandledPromiseRejections (replaced by noUnhandledRejections) and noConsoleErrors
// (replaced below).
export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';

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

// The robot leaves pages fast (a link, a language switch, Reload, Back), which can abort
// SvelteKit's import of one of the app's own modules mid-flight (#415). SvelteKit owns that
// import, so the app can't catch it. One preview server serves one build here, so a failed
// import of an `/_app/immutable/` file can't be a missing file: it is always such an abort.
const ABORTED_APP_IMPORT =
	/^Uncaught \(in promise\) TypeError: Failed to fetch dynamically imported module: \S+\/_app\/immutable\//;

const rejections = extract((state: State) =>
	state.errors.uncaughtExceptions
		.map((e) => `${e.text} ${e.remote_object?.description ?? ''}`)
		.filter((text) => text.startsWith('Uncaught (in promise)')),
);

/** No unhandled promise rejections, except the app's own import aborted by leaving the page. */
export const noUnhandledRejections = always(() =>
	rejections.current.every((text) => ABORTED_APP_IMPORT.test(text)),
);

// The same aborted import is also logged as a console error (CI run 49113278958), which
// Bombadil's default noConsoleErrors would report. The log's args hold the message text,
// so match the serialised args rather than a fixed shape.
const ABORTED_APP_IMPORT_LOG =
	/Failed to fetch dynamically imported module: \S+\/_app\/immutable\//;

const consoleErrors = extract((state: State) =>
	state.console
		.filter((entry) => entry.level === 'error')
		.map((entry) => JSON.stringify(entry.args)),
);

/** No console errors, except the app's own import aborted by leaving the page (#415). */
export const noConsoleErrors = always(() =>
	consoleErrors.current.every((text) => ABORTED_APP_IMPORT_LOG.test(text)),
);
