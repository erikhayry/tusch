// @vitest-environment happy-dom
// #630: a bottom-sheet Drawer moves focus in and gives it back, with its mounts running as
// in a browser (`document-harness.ts`).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { BrowserHost } from 'effect/ui/html';
import { activate, button, container, popovers, pressKey, query, settle } from './document-harness';
import { ComicDetailsSheet } from './drawer.story';

describe('Drawer in a document (#630)', () => {
	it.effect('focus moves into the sheet, and Escape gives it back to the trigger', () =>
		Effect.gen(function* () {
			yield* popovers;
			const root = yield* BrowserHost.mountEffect(ComicDetailsSheet, {}, yield* container);
			yield* settle;
			const trigger = button('Comic details');
			activate(trigger);
			yield* settle;
			const sheet = query('[role="dialog"]');
			assert.isTrue(sheet.contains(document.activeElement));
			pressKey('Escape');
			yield* settle;
			assert.isFalse(root.model()?.open);
			assert.strictEqual(document.activeElement, trigger);
		}).pipe(Effect.scoped),
	);
});
