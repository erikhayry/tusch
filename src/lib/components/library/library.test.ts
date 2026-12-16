import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { m } from '#lib/paraglide/messages.js';
import { Library } from './library';

describe('Library', () => {
	it.effect('says the library is empty under "Your comics" (REQ-326-1)', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Library, {});
			scene
				.expect(HtmlLocator.role('heading', { level: 1 }))
				.toHaveText(m.yourComics())
				.expect(HtmlLocator.role('paragraph'))
				.toHaveText(m.emptyLibrary());
		}),
	);
});
