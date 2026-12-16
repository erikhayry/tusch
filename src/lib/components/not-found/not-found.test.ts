import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Locator } from 'effect/ui/testing';
import { m } from '#lib/paraglide/messages.js';
import { NotFound } from './not-found';

const comicId = 'dddddddd-0000-4000-8000-000000000001';

describe('NotFound (REQ-024)', () => {
	it.effect('a missing comic links back to the Library', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(NotFound, { missing: 'comic', comicId: null });
			scene
				.expect(HtmlLocator.role('heading', { level: 1 }))
				.toHaveText(m.notFoundTitle())
				.expect(HtmlLocator.role('link', { name: m.backToLibrary() }))
				.toHaveAttribute('href', '/');
		}),
	);

	it.effect('a missing panel links back to its comic', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(NotFound, { missing: 'panel', comicId });
			scene
				.expect(Locator.text(m.panelNotFound()))
				.toExist()
				.expect(HtmlLocator.role('link', { name: m.backToComic() }))
				.toHaveAttribute('href', `/comic/${comicId}`);
		}),
	);
});
