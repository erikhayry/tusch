// Takes the installed app's first frame away (#834) once the app has drawn a screen.

const FADE = 150;
/** A start within this many milliseconds shows no animation: Blot is barely a drop (#835). */
const QUICK = 450;
const OPENING = 400;
/** How wide the ink is around the circle the app opens in. */
const EDGE = 80;

/** Whether a screen has anything in it: `<main>` is empty while the comics or a chunk load. */
const hasScreen = (app: Element) => app.querySelector('main *') !== null;

/** How long the first frame has shown, by the clock its own animations run on. */
function shownFor(startup: HTMLElement): number {
	const times = startup.getAnimations({ subtree: true }).map(({ currentTime }) => currentTime);
	return Math.max(0, ...times.filter((time) => typeof time === 'number'));
}

function fadeOut(startup: HTMLElement): void {
	const fade = startup.animate({ opacity: 0 }, { duration: FADE, fill: 'forwards' });
	fade.addEventListener('finish', () => startup.remove());
}

/** Opens the app over the frame in a growing circle with an edge of ink, from where Blot is. */
function openFrom(startup: HTMLElement, app: HTMLElement): void {
	const blot = startup.querySelector('[data-blot] path')?.getBoundingClientRect();
	const x = blot ? blot.x + blot.width / 2 : innerWidth / 2;
	const y = blot ? blot.y + blot.height / 2 : innerHeight / 2;
	const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
	const ink = document.createElement('div');
	const size = (reach + EDGE) * 2;
	ink.style.cssText = `position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:currentColor`;
	startup.append(ink);
	// Above the frame while it opens; `clip-path` leaves what is fixed inside it in place.
	app.style.cssText = 'position:relative;z-index:2;min-height:100vh;background:var(--paper)';
	const timing = { duration: OPENING, easing: 'ease-in', fill: 'both' } as const;
	ink.animate({ transform: ['scale(0)', 'scale(1)'] }, timing);
	const opening = app.animate(
		{ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
		timing,
	);
	opening.addEventListener('finish', () => {
		startup.remove();
		app.removeAttribute('style');
		opening.cancel();
	});
}

function end(startup: HTMLElement, app: HTMLElement): void {
	const shown = getComputedStyle(startup).display !== 'none';
	if (!shown || matchMedia('(prefers-reduced-motion: reduce)').matches) {
		startup.remove();
		return;
	}
	// The app is ready: nothing the user does may land on the picture.
	startup.style.pointerEvents = 'none';
	if (shownFor(startup) < QUICK) {
		fadeOut(startup);
	} else {
		openFrom(startup, app);
	}
}

/** Ends it when `app` has its first real screen, at once if it has one already. */
export function endStartup(app: HTMLElement): void {
	const startup = document.getElementById('startup');
	if (!startup) {
		return;
	}
	if (hasScreen(app)) {
		end(startup, app);
		return;
	}
	const drawn = new MutationObserver(() => {
		if (hasScreen(app)) {
			drawn.disconnect();
			end(startup, app);
		}
	});
	drawn.observe(app, { childList: true, subtree: true });
}
