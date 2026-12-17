// @vitest-environment happy-dom
// #630: an AlertDialog moves focus in and gives it back, with its mounts running as in a
// browser (`document-harness.ts`).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { BrowserHost } from 'effect/ui/html';
import { DeleteComic } from './alert-dialog.story';
import { activate, button, container, popovers, pressKey, query, settle } from './document-harness';

describe('AlertDialog in a document (#630)', () => {
	it.effect('focus goes to Cancel, and Escape gives it back to the trigger', () =>
		Effect.gen(function* () {
			yield* popovers;
			const root = yield* BrowserHost.mountEffect(DeleteComic, {}, yield* container);
			yield* settle;
			activate(button('Delete comic'));
			yield* settle;
			assert.strictEqual(query('[role="alertdialog"]').getAttribute('aria-modal'), 'true');
			assert.strictEqual(document.activeElement, button('Cancel'));
			pressKey('Escape');
			yield* settle;
			assert.isFalse(root.model()?.confirming);
			assert.isFalse(root.model()?.deleted);
			assert.strictEqual(document.activeElement?.textContent, 'Delete comic');
		}).pipe(Effect.scoped),
	);
});
