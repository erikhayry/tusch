// A browser may cache a failed lazy chunk request, so one reload can fix it. But a chunk that
// keeps failing (a network that drops it, a blocked script) would reload the page forever and
// the user would never see the message, so the page reloads at most once for it. The mark lives
// in `sessionStorage` (per tab) and is forgotten once a lazy part has loaded, so a later failure
// in the same tab still gets its one reload. Without `sessionStorage` there is no reload: a
// message is better than a loop.

const RELOADED_KEY = 'tusch_chunk_reloaded';

/** Reloads the page once for a failed chunk; a second failure is left to the screen to show. */
export const reloadOnceForFailedChunk = (): void => {
	try {
		if (sessionStorage.getItem(RELOADED_KEY) !== null) {
			return;
		}
		sessionStorage.setItem(RELOADED_KEY, '1');
	} catch {
		return;
	}
	location.reload();
};

/** A lazy part loaded, so a later failed chunk may reload the page once again. */
export const partLoaded = <Part>(part: Part): Part => {
	try {
		sessionStorage.removeItem(RELOADED_KEY);
	} catch {
		// Nothing was marked if storage is unavailable.
	}
	return part;
};
