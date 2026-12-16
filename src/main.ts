import './styles/index.css';
import { Effect, Layer } from 'effect';
import { Router } from 'effect/ui';
import { BrowserHost, BrowserRouter } from 'effect/ui/html';
import { BrowserLive } from '#lib/client/layers.ts';
import { App } from '#lib/components/app/app.ts';
import { AppRoute } from '#lib/routes.ts';

// A browser may cache a failed chunk request; reloading fetches it again.
window.addEventListener('vite:preloadError', () => location.reload());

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
