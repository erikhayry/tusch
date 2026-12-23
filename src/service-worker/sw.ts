/// <reference lib="webworker" />
// The service worker: it makes the installed app open offline after one online visit
// (REQ-93-2). It precaches the app shell, every chunk (the lazy ones too) and the static
// files, and leaves every other request to the network untouched (REQ-93-3).
//
// Built by the `serviceWorker` plugin in vite.config.ts, which writes the build's file
// list and version over `__TUSCH_PRECACHE__`. Its own tsconfig gives it the worker's
// types, so the app's program (and Effect's lint rules for the app) never see it.
export {};

declare const self: ServiceWorkerGlobalScope;
declare const __TUSCH_PRECACHE__: { readonly version: string; readonly files: readonly string[] };

const { version, files } = __TUSCH_PRECACHE__;
// One cache per build: activate deletes every other, an older version's included (REQ-93-4).
const CACHE = `tusch-${version}`;
// Every route renders in the client, so one shell serves them all.
const SHELL = '/';
/** How long a page may keep the user waiting before the stored shell opens instead (#834). */
const PATIENCE = 1000;
const PRECACHED = new Set<string>(files);

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll([...files]))
			// Take over without waiting for every tab to close: the next load runs this build.
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
			)
			.then(() => self.clients.claim()),
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	// Anything not answered here goes to the network untouched, with no respondWith, so the
	// browser (and Playwright's page.route) handles it as usual: every POST, other origins
	// and the API, whose key and results are never cached (REQ-029).
	if (request.method !== 'GET') {
		return;
	}
	const url = new URL(request.url);
	if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
		return;
	}
	if (request.mode === 'navigate') {
		event.respondWith(networkThenShell(request));
		return;
	}
	if (PRECACHED.has(url.pathname)) {
		event.respondWith(cacheFirst(url.pathname, request));
	}
});

/**
 * A page from the network, or the cached shell when offline or when the network takes longer
 * than a second: the client routes from there. The shell and its files are one build, and a
 * newer one is installed for the next start.
 */
async function networkThenShell(request: Request): Promise<Response> {
	const network = fetch(request).catch(() => null);
	const late = new Promise<null>((resolve) => setTimeout(resolve, PATIENCE, null));
	const answer = await Promise.race([network, late]);
	if (answer) {
		return answer;
	}
	const shell = await (await caches.open(CACHE)).match(SHELL);
	return shell ?? (await network) ?? Response.error();
}

/** Matched by path: a preload's headers would otherwise miss the copy stored at install. */
async function cacheFirst(path: string, request: Request): Promise<Response> {
	const cached = await (await caches.open(CACHE)).match(path);
	return cached ?? fetch(request);
}
