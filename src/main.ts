import { Effect } from 'effect';
import { BrowserHost } from 'effect/ui/html';
import { App } from '#lib/components/app/app.ts';

const program = Effect.gen(function* () {
	const container = document.getElementById('app');
	if (!container) {
		return yield* Effect.die(new Error('index.html has no #app element'));
	}
	yield* BrowserHost.mountEffect(App, {}, container);
	// Tests wait for this before they press keys (docs/rules/testing.md, "Driving the UI").
	document.documentElement.dataset.hydrated = '';
	return yield* Effect.never;
});

Effect.runFork(program.pipe(Effect.scoped));
