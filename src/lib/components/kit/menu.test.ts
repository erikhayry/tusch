// #630: a Menu opens from its trigger by keyboard, moves with the arrow keys, picks with
// Enter, and closes on Escape (the panel's "More" menu, REQ-037).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { TestHost } from 'effect/ui/testing';
import { PanelActions } from './menu.story';

const trigger = HtmlLocator.role('button', { name: 'More' });
const item = (name: string) => HtmlLocator.role('menuitem', { name });

/**
 * Opens the menu by keyboard. The positioner's mount moves focus into the popup, and only
 * a browser runs it (styling.md, "Kit notes"), so the Play focuses the highlighted item.
 */
const openByKeyboard = <M, Msg, E, P>(play: HtmlPlay.HtmlPlay<M, Msg, E, P>) =>
	Effect.gen(function* () {
		yield* play.focus(trigger);
		yield* play.press('ArrowDown');
		yield* play.expect(trigger).toHaveAttribute('aria-expanded', 'true');
		yield* play.expect(item('Duplicate')).toHaveAttribute('data-highlighted', '');
		yield* play.focus(item('Duplicate'));
	});

describe('Menu (#630)', () => {
	it.effect('ArrowDown opens it on the first item; the arrows move and Enter picks', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(PanelActions, {});
			yield* openByKeyboard(play);
			// The highlight moves; focus follows it through the same browser-only mount.
			yield* play.press('ArrowDown');
			yield* play.expect(item('Move to…')).toHaveAttribute('data-highlighted', '');
			yield* play.expect(item('Duplicate')).toHaveAttribute('tabindex', '-1');
			yield* play.focus(item('Move to…'));
			yield* play.press('Enter');
			assert.strictEqual(play.root.model()?.picked, 'move');
			yield* play.expect(trigger).toHaveAttribute('aria-expanded', 'false');
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);

	it.effect('Escape closes it without picking', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(PanelActions, {});
			yield* openByKeyboard(play);
			yield* play.press('Escape');
			yield* play.expect(trigger).toHaveAttribute('aria-expanded', 'false');
			assert.isNull(play.root.model()?.picked);
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);
});
