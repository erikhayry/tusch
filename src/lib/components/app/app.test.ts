import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { m } from '#lib/paraglide/messages.js';
import { App } from './app';

describe('App', () => {
	it.effect("shows the app's name as the page heading (REQ-621-1)", () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(App, {});
			scene.expect(HtmlLocator.role('heading', { level: 1 })).toHaveText(m.tusch());
		}),
	);
});
