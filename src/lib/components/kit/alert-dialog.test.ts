// #630: an AlertDialog asks before a removal, and its confirm button repeats the action
// (forms.md, "Loading and errors").
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';
import { DeleteComic } from './alert-dialog.story';

const opener = HtmlLocator.role('button', { name: 'Delete comic' });
const dialog = HtmlLocator.role('alertdialog', { name: 'Delete this comic?' });
const cancel = HtmlLocator.role('button', { name: 'Cancel' });

const openIt = <M, Msg, E, P>(play: HtmlPlay.HtmlPlay<M, Msg, E, P>) =>
	Effect.gen(function* () {
		yield* play.focus(opener);
		// Enter on the trigger arrives as its click (styling.md, "Kit notes").
		yield* play.click(opener);
		yield* play.expect(dialog).toHaveAttribute('aria-modal', 'true');
	});

// Focus moves and Escape run in mounts: alert-dialog.document.test.ts proves them.
describe('AlertDialog (#630)', () => {
	it.effect('opens modal, labelled by its title', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(DeleteComic, {});
			yield* openIt(play);
			assert.isTrue(play.root.model()?.confirming);
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);

	it.effect('Cancel closes it and deletes nothing', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(DeleteComic, {});
			yield* openIt(play);
			yield* play.click(cancel);
			assert.deepStrictEqual(play.root.model(), { confirming: false, deleted: false });
			yield* play.expect(dialog).toBeAbsent();
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);

	it.effect('the confirm button repeats the action and deletes', () =>
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(DeleteComic, {});
			yield* openIt(play);
			const confirm = Locator.inside(dialog, HtmlLocator.role('button', { name: 'Delete comic' }));
			yield* play.click(confirm);
			assert.deepStrictEqual(play.root.model(), { confirming: false, deleted: true });
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
	);
});
