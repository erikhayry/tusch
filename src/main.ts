import './styles/index.css';
import { Effect, Layer } from 'effect';
import { Router } from 'effect/ui';
import { BrowserHost, BrowserRouter } from 'effect/ui/html';
import { BrowserLive } from '#lib/client/layers.ts';
import { App } from '#lib/components/app/app.ts';
import { AppRoute } from '#lib/routes.ts';
import { followThemeColor } from './styles/theme-color.ts';

// A browser may cache a failed chunk request; reloading fetches it again.
window.addEventListener('vite:preloadError', () => location.reload());

followThemeColor();

// Only a production build has a worker (vite.config.ts, `serviceWorker`): in `vite dev`
// it would serve stale modules. E2E runs the production build, so it is tested. It waits
// for `load`, so precaching doesn't compete with the first visit's own requests.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
	window.addEventListener('load', () => {
		navigator.serviceWorker.register('/sw.js', { type: 'module' }).catch(() => {
			// Without a worker the app still works online; it only won't open offline.
		});
	});
}

const program = Effect.gen(function* () {
	const container = document.getElementById('app');
	if (!container) {
		return yield* Effect.die(new Error('index.html has no #app element'));
	}
	yield* BrowserHost.mountEffect(App, Router.props(AppRoute), container);
	// Tests wait for this before they press keys (docs/rules/testing.md, "Driving the UI").
	document.documentElement.dataset.hydrated = '';
	return yield* Effect.never;
});

// The entry provides only platform Layers; the App provides the domain (architecture.md).
Effect.runFork(
	program.pipe(
		Effect.scoped,
		Effect.provide(Layer.mergeAll(BrowserRouter.layer({ routes: AppRoute }), BrowserLive)),
	),
);
