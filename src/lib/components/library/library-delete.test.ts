import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Component, Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { DeleteComic, DeleteComicFailure } from '#lib/features/comics/client/delete-comic.ts';
import type { Comic } from '#lib/types/comic.ts';
import { LibraryMessage } from './library/model';
import { LibraryNoDeps } from './library';

const comics = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const [first, second] = comics.map(({ id }) => id) as [string, string];
const LONE = 'aaaaaaaa-0000-4000-8000-0000000000a1';
const HEAD = 'aaaaaaaa-0000-4000-8000-0000000000a2';
const EPISODE = 'aaaaaaaa-0000-4000-8000-0000000000a3';

const library = () =>
	Story.make(LibraryNoDeps, {}).pipe(Effect.map((s) => s.loaded('comics', comics)));

describe('Library deleting', () => {
	it.effect('deletes once however often it is confirmed (REQ-002)', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedAction({ comicId: first, action: 'delete' }))
				.send(LibraryMessage.ConfirmedDelete())
				.expectExact(DeleteComic)
				.keepPending(DeleteComic)
				.send(LibraryMessage.ConfirmedDelete());
			assert.strictEqual(s.pending.length, 1);
			assert.deepStrictEqual(s.pending[0]?.command.args, { comicId: first });
			// Focus goes to the next comic's menu button (REQ-225-5).
			// Focus moves once the dialog has closed (#731).
			s.resolve(DeleteComic, Component.noop)
				.send(LibraryMessage.SettledDeleteDialog())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.confirming);
			assert.isFalse(s.model.deleting);
		}),
	);

	it.effect('focus goes to the next comic when the library reloads first (#1018)', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedAction({ comicId: first, action: 'delete' }))
				.send(LibraryMessage.ConfirmedDelete())
				.loaded('comics', comics.slice(1))
				.resolve(DeleteComic, Component.noop)
				.send(LibraryMessage.SettledDeleteDialog());
			assert.include(JSON.stringify(s.pending[0]?.command.args), second);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('Cancel closes the dialog and sends focus back (REQ-454-1)', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedAction({ comicId: second, action: 'delete' }))
				.send(LibraryMessage.CancelledDelete())
				// Not while the dialog still closes, but once it has (#731).
				.expectExact()
				.send(LibraryMessage.SettledDeleteDialog())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.confirming);
		}),
	);

	it.effect('says so when the comic can\u2019t be deleted', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedAction({ comicId: first, action: 'delete' }))
				.send(LibraryMessage.ConfirmedDelete())
				.fail(DeleteComic, new DeleteComicFailure());
			assert.isTrue(s.model.failed);
			assert.isNull(s.model.confirming);
		}),
	);

	it.effect('ignores an action it doesn\u2019t know', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.OpenedMenu({ comicId: first }))
				.send(LibraryMessage.PickedAction({ comicId: first, action: 'rename' }))
				.expectNone();
			assert.isNull(s.model.menuFor);
			assert.isNull(s.model.confirming);
		}),
	);

	it.effect('REQ-499: New episode in the tile menu opens the composer with that comic', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.OpenedMenu({ comicId: first }))
				.send(LibraryMessage.PickedAction({ comicId: first, action: 'episode' }))
				.expectExact(Router.Push);
			assert.isNull(s.model.menuFor);
			assert.isNull(s.model.confirming);
			s.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect('REQ-533-4: focus goes to a closed series when the next comic is in it', () =>
		Effect.gen(function* () {
			const lone: Comic = { ...(comics[0] as Comic), id: LONE };
			const series = [
				lone,
				{ ...(comics[0] as Comic), id: HEAD },
				{ ...(comics[1] as Comic), id: EPISODE, groupId: HEAD },
			];
			const s = yield* Story.make(LibraryNoDeps, {}).pipe(
				Effect.map((story) => story.loaded('comics', series)),
			);
			s.send(LibraryMessage.PickedAction({ comicId: LONE, action: 'delete' }))
				.send(LibraryMessage.ConfirmedDelete())
				.resolve(DeleteComic, Component.noop)
				.send(LibraryMessage.SettledDeleteDialog());
			const focus = s.pending[0]?.command.args as { readonly ref?: { readonly key?: string } };
			assert.include(JSON.stringify(focus), HEAD);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);
});
