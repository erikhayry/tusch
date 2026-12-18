import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { ImportComic } from '#lib/features/comics/client/import-comic-file.ts';
import { LibraryMessage, LibraryNoDeps } from './library';

const library = () => Story.make(LibraryNoDeps, {}).pipe(Effect.map((s) => s.loaded('comics', [])));
const file = new File(['{}'], 'My comic.json', { type: 'application/json' });

describe("The Library's New menu", () => {
	it.effect('REQ-726-1: Quick strip and Write it yourself open the composer on that mode', () =>
		Effect.gen(function* () {
			for (const mode of ['strip', 'written'] as const) {
				const s = yield* library();
				s.send(LibraryMessage.OpenedNewMenu())
					.send(LibraryMessage.PickedNew({ value: mode }))
					.expectExact(Router.Push);
				assert.isFalse(s.model.newMenuOpen);
				assert.deepStrictEqual(JSON.parse(JSON.stringify(s.pending[0]?.command.args)).route, {
					_tag: 'Composer',
					params: {},
					search: { mode },
				});
				s.resolve(Router.Push, 'navigated');
			}
		}),
	);

	it.effect('REQ-493-1: Import opens the file picker, but not while a file is imported', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedNew({ value: 'import' }))
				.expectExact(HtmlCommand.ShowPicker)
				.resolve(HtmlCommand.ShowPicker, { found: true, opened: true });
			s.send(LibraryMessage.PickedImport({ file }))
				.keepPending(ImportComic)
				.send(LibraryMessage.PickedNew({ value: 'import' }));
			assert.strictEqual(s.pending.length, 1);
			s.resolve(ImportComic, { comicId: '3f1c9a2e-7b4d-4c5e-9f6a-1b2c3d4e5f60', copy: false })
				.expectExact(Router.Push)
				.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect('an unknown item only closes the menu', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.OpenedNewMenu())
				.send(LibraryMessage.PickedNew({ value: 'elsewhere' }))
				.expectExact();
			assert.isFalse(s.model.newMenuOpen);
		}),
	);
});
