// Takes the installed app's first frame away (#834) once the app has drawn a screen.

const FADE = 150;

/** Whether a screen has anything in it: `<main>` is empty while the comics or a chunk load. */
const hasScreen = (app: Element) => app.querySelector('main *') !== null;

function end(startup: HTMLElement): void {
	const shown = getComputedStyle(startup).display !== 'none';
	if (!shown || matchMedia('(prefers-reduced-motion: reduce)').matches) {
		startup.remove();
		return;
	}
	// The app under it is ready: nothing the user does may land on the picture.
	startup.style.pointerEvents = 'none';
	const fade = startup.animate({ opacity: 0 }, { duration: FADE, fill: 'forwards' });
	fade.addEventListener('finish', () => startup.remove());
}

/** Ends it when `app` has its first real screen, at once if it has one already. */
export function endStartup(app: Element): void {
	const startup = document.getElementById('startup');
	if (!startup) {
		return;
	}
	if (hasScreen(app)) {
		end(startup);
		return;
	}
	const drawn = new MutationObserver(() => {
		if (hasScreen(app)) {
			drawn.disconnect();
			end(startup);
		}
	});
	drawn.observe(app, { childList: true, subtree: true });
}
