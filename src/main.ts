import './styles/index.css';
import { Effect } from 'effect';
import { BrowserHost } from 'effect/ui/html';
import { BrowserLive } from '#lib/client/layers.ts';
import { App } from '#lib/components/app/app.ts';
import { m } from '#lib/paraglide/messages.js';

const program = Effect.gen(function* () {
	const container = document.getElementById('app');
	if (!container) {
		return yield* Effect.die(new Error('index.html has no #app element'));
	}
	// The app's name in the visitor's language; index.html holds the English one until now.
	document.title = m.tusch();
	yield* BrowserHost.mountEffect(App, {}, container);
	// Tests wait for this before they press keys (docs/rules/testing.md, "Driving the UI").
	document.documentElement.dataset.hydrated = '';
	return yield* Effect.never;
});

Effect.runFork(program.pipe(Effect.scoped, Effect.provide(BrowserLive)));
