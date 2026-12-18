// @vitest-environment happy-dom
// #630: a Menu moves focus into its popup, along its items and back to the trigger, with
// its mounts running as in a browser (`document-harness.ts`).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { BrowserHost } from 'effect/ui/html';
import { button, container, popovers, pressKey, query, settle } from './document-harness';
import { PanelActions } from './menu.story';

const item = (value: string) => query(`[data-menu-item="${value}"]`);

describe('Menu in a document (#630)', () => {
	it.effect('focus follows the arrows, Enter picks, and focus returns to the trigger', () =>
		Effect.gen(function* () {
			yield* popovers;
			const root = yield* BrowserHost.mountEffect(PanelActions, {}, yield* container);
			yield* settle;
			const trigger = button('More');
			trigger.focus();
			pressKey('ArrowDown');
			yield* settle;
			assert.strictEqual(document.activeElement, item('duplicate'));
			pressKey('ArrowDown');
			yield* settle;
			assert.strictEqual(document.activeElement, item('move'));
			pressKey('Enter');
			yield* settle;
			assert.strictEqual(root.model()?.picked, 'move');
			assert.strictEqual(document.activeElement, trigger);
		}).pipe(Effect.scoped),
	);
});
