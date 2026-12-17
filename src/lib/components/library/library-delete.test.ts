import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { DeleteComic, DeleteComicFailure } from '#lib/features/comics/client/delete-comic.ts';
import type { Comic } from '#lib/types/comic.ts';
import { LibraryMessage, LibraryNoDeps } from './library';

const comics = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const [first, second] = comics.map(({ id }) => id) as [string, string];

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
			s.resolve(DeleteComic, Component.noop).resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.confirming);
			assert.isFalse(s.model.deleting);
		}),
	);

	it.effect('Cancel closes the dialog and sends focus back (REQ-454-1)', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedAction({ comicId: second, action: 'delete' }))
				.send(LibraryMessage.CancelledDelete())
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
});
