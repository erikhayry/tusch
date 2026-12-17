// #630: a Drawer as a bottom sheet opens from its trigger and closes from its close part.
// Focus and Escape run in mounts: drawer.document.test.ts proves them.
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { TestHost } from 'effect/ui/testing';
import { ComicDetailsSheet } from './drawer.story';

const sheet = HtmlLocator.role('dialog', { name: 'Comic details' });

describe('Drawer (#630)', () => {
	it.effect('opens as a modal sheet that swipes down, and Close closes it', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(ComicDetailsSheet, {});
			yield* play.click(HtmlLocator.role('button', { name: 'Comic details' }));
			yield* play.expect(sheet).toHaveAttribute('aria-modal', 'true');
			yield* play.expect(sheet).toHaveAttribute('data-swipe-direction', 'down');
			yield* play.click(HtmlLocator.role('button', { name: 'Close' }));
			assert.isFalse(play.root.model()?.open);
			yield* play.expect(sheet).toBeAbsent();
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);
});
