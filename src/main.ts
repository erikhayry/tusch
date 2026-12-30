import './styles/index.css';
// First, so the browser's language is registered before any message reads the locale
// (src/lib/client/browser-language.ts).
import '#lib/client/browser-language.ts';
import { Effect, Layer, Option, Schema } from 'effect';
import { Router } from 'effect/ui';
import { BrowserHost, BrowserRouter } from 'effect/ui/html';
import { reloadOnceForFailedChunk } from '#lib/client/chunk-reload.ts';
import { BrowserLive } from '#lib/client/layers.ts';
import { startMonitoring } from '#lib/client/monitoring.ts';
import { App } from '#lib/components/app/app.ts';
import { readSavedProvider } from '#lib/features/settings/client/saved-provider.ts';
import { readUseAi } from '#lib/features/settings/client/use-ai.ts';
import { ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { AppRoute } from '#lib/routes.ts';
import { endStartup } from './startup/end-startup.ts';
import { stylesLoaded } from './startup/styles-loaded.ts';
import { followThemeColor } from './styles/theme-color.ts';

startMonitoring(import.meta.env.PUBLIC_SENTRY_DSN);

// A browser may cache a failed chunk request; reloading fetches it again, once (chunk-reload.ts).
window.addEventListener('vite:preloadError', () => reloadOnceForFailedChunk());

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
	yield* Effect.promise(stylesLoaded);
	// index.html says `en`; the page's language is the app's, for screen readers and hyphenation.
	const locale = getLocale();
	document.documentElement.lang = locale;
	// Reads the colour from the stylesheet.
	followThemeColor();
	// The script in <head> has already applied a stored theme (src/styles/theme-script.ts);
	// without one the page follows the system.
	const theme = Option.getOrElse(
		Schema.decodeUnknownOption(ThemeChoiceSchema)(document.documentElement.dataset.theme),
		() => 'system' as const,
	);
	const provider = yield* readSavedProvider;
	const ai = yield* readUseAi;
	const props = Router.props(AppRoute).pipe(
		Effect.map((routed) => ({
			...routed,
			preferences: { locale, theme, provider, ai },
		})),
	);
	yield* BrowserHost.mountEffect(App, props, container);
	endStartup(container);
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
