import './styles/index.css';
import { Effect, Layer, Option, Schema } from 'effect';
import { Router } from 'effect/ui';
import { BrowserHost, BrowserRouter } from 'effect/ui/html';
import { BrowserLive } from '#lib/client/layers.ts';
import { startMonitoring } from '#lib/client/monitoring.ts';
import { App } from '#lib/components/app/app.ts';
import {
	STYLE_LOOK_STORAGE_KEY,
	styleLookOf,
} from '#lib/features/settings/contracts/style-look.ts';
import { ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { AppRoute } from '#lib/routes.ts';
import { followThemeColor } from './styles/theme-color.ts';

startMonitoring(import.meta.env.PUBLIC_SENTRY_DSN);

// A browser may cache a failed chunk request; reloading fetches it again.
window.addEventListener('vite:preloadError', () => location.reload());

followThemeColor();

/** Blocked storage reads as nothing stored. */
const storedStyleLook = (): unknown => {
	try {
		return localStorage.getItem(STYLE_LOOK_STORAGE_KEY);
	} catch {
		return null;
	}
};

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
	// The script in <head> has already applied a stored theme (src/styles/theme-script.ts);
	// without one the page follows the system.
	const theme = Option.getOrElse(
		Schema.decodeUnknownOption(ThemeChoiceSchema)(document.documentElement.dataset.theme),
		() => 'system' as const,
	);
	const styleLook = styleLookOf(storedStyleLook());
	const props = Router.props(AppRoute).pipe(
		Effect.map((routed) => ({ ...routed, locale: getLocale(), theme, styleLook })),
	);
	yield* BrowserHost.mountEffect(App, props, container);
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
