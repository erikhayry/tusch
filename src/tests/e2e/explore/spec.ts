// What the exploring robot checks in every state it reaches (REQ-383-1). Bombadil loads
// this file itself; app/steps/explore.ts starts it. An app-wide invariant goes here.
import { always, extract } from '@antithesishq/bombadil';
import type { State } from '@antithesishq/bombadil/browser';

// Bombadil's default clicking, typing, scrolling and navigation.
export { defaultActions } from '@antithesishq/bombadil/browser/defaults';
// Its default properties, except noHttpErrorCodes (replaced by noErrorPages),
// noUnhandledPromiseRejections (replaced by noUnhandledRejections) and noConsoleErrors
// (replaced below).
export { noUncaughtExceptions } from '@antithesishq/bombadil/browser/defaults/properties';

const pageStatus = extract((state: State) => {
	const entry = state.window.performance.getEntriesByType('navigation')[0];
	return entry instanceof PerformanceNavigationTiming ? entry.responseStatus : null;
});

/** No page answers with an error status: every address serves the app. */
export const noErrorPages = always(() => (pageStatus.current ?? 0) < 400);

// How many elements a page that doesn't fit names in the trace.
const WIDE_ELEMENTS = 5;

// Whether the page fits, and if not, the elements that stick out past the screen, so the trace
// names what made a page scroll sideways (#901: a brief overflow no replay could rebuild).
const width = extract((state: State) => {
	const root = state.document.documentElement;
	if (root.scrollWidth <= root.clientWidth) {
		return { fits: true, wide: [] };
	}
	const wide = [...state.document.querySelectorAll('body *')]
		.map((el) => ({ el, right: el.getBoundingClientRect().right }))
		.filter(({ right }) => right > root.clientWidth)
		.slice(0, WIDE_ELEMENTS)
		.map(({ el, right }) => ({
			tag: el.tagName.toLowerCase(),
			className: typeof el.className === 'string' ? el.className : '',
			right: Math.round(right),
			text: (el.textContent ?? '').trim().slice(0, 40),
		}));
	return { fits: false, wide };
});

/** No page scrolls sideways at the robot's 320 px width (REQ-040). */
export const noHorizontalScroll = always(() => width.current.fits);

// The robot leaves pages fast (a link, Reload, Back), which can abort the import of one of
// the app's lazily loaded views mid-flight. One preview server serves one build here, so a
// failed import of one of its own `/assets/` files can't be a missing file: it is always
// such an abort, and the app reloads on it (src/main.ts, `vite:preloadError`).
const ABORTED_APP_IMPORT = /Failed to fetch dynamically imported module: \S+\/assets\//;

const rejections = extract((state: State) =>
	state.errors.uncaughtExceptions
		.map((e) => `${e.text} ${e.remote_object?.description ?? ''}`)
		.filter((text) => text.startsWith('Uncaught (in promise)')),
);

/** No unhandled promise rejections, except the app's own import aborted by leaving the page. */
export const noUnhandledRejections = always(() =>
	rejections.current.every((text) => ABORTED_APP_IMPORT.test(text)),
);

// The same aborted import may also be logged as a console error. The log's args hold the
// message text, so match the serialised args rather than a fixed shape.
const consoleErrors = extract((state: State) =>
	state.console
		.filter((entry) => entry.level === 'error')
		.map((entry) => JSON.stringify(entry.args)),
);

/** No console errors, except the app's own import aborted by leaving the page. */
export const noConsoleErrors = always(() =>
	consoleErrors.current.every((text) => ABORTED_APP_IMPORT.test(text)),
);
