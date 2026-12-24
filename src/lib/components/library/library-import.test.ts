import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Router } from 'effect/ui';
import { Story } from 'effect/ui/testing';
import { ImportComic } from '#lib/features/comics/client/import-comic-file.ts';
import { ImportComicFailure } from '#lib/features/comics/contracts/comic-file.ts';
import { m } from '#lib/paraglide/messages.js';
import { LibraryMessage } from './library/model';
import { LibraryNoDeps } from './library';
import { HeaderHeight } from '../header/header-height';
import { PreferencesNoDeps } from '../preferences/preferences';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;

const COMIC_ID = '3f1c9a2e-7b4d-4c5e-9f6a-1b2c3d4e5f60';
const file = new File(['{}'], 'My comic.json', { type: 'application/json' });

const library = () => Story.make(LibraryNoDeps, {}).pipe(Effect.map((s) => s.loaded('comics', [])));

describe('Library importing', () => {
	it.effect('REQ-493-1: imports a picked file once, however often it is picked meanwhile', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedImport({ file }))
				.expectExact(ImportComic)
				.keepPending(ImportComic)
				.send(LibraryMessage.PickedImport({ file }));
			assert.strictEqual(s.pending.length, 1);
			assert.deepStrictEqual(s.pending[0]?.command.args, { file });
			assert.isTrue(s.model.importing);
			s.fail(ImportComic, new ImportComicFailure({ reason: 'damaged' }));
		}),
	);

	it.effect('REQ-493-2: opens the imported comic, saying when it is a copy', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedImport({ file })).resolve(ImportComic, {
				comicId: COMIC_ID,
				copy: true,
			});
			assert.isFalse(s.model.importing);
			s.expectExact(Router.Push);
			assert.deepStrictEqual(JSON.parse(JSON.stringify(s.pending[0]?.command.args)).route, {
				_tag: 'Comic',
				params: { comicId: COMIC_ID },
				search: { imported: 'copy' },
			});
			s.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect('REQ-493-3: a dropped file that is not JSON is refused as not a comic file', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.RejectedImport());
			assert.strictEqual(s.model.importError, 'notComicFile');
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('REQ-493-4: a refusal stays until the next file is picked', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.PickedImport({ file })).fail(
				ImportComic,
				new ImportComicFailure({ reason: 'damaged' }),
			);
			assert.strictEqual(s.model.importError, 'damaged');
			assert.isFalse(s.model.importing);
			s.send(LibraryMessage.PickedImport({ file }));
			assert.isNull(s.model.importError);
			s.fail(ImportComic, new ImportComicFailure({ reason: 'damaged' }));
		}),
	);

	it.effect(
		'REQ-290-2: a backup opens no comic, and what it brought stays until the next file',
		() =>
			Effect.gen(function* () {
				const s = yield* library();
				const restored = { added: 2, had: 1, damaged: 0, full: true };
				s.send(LibraryMessage.PickedImport({ file })).resolve(ImportComic, restored).expectNone();
				assert.isFalse(s.model.importing);
				assert.deepInclude(s.model.restored, restored);
				s.send(LibraryMessage.PickedImport({ file }));
				assert.isNull(s.model.restored);
				s.fail(ImportComic, new ImportComicFailure({ reason: 'damaged' }));
			}),
	);

	// Import is in the side panel, which the empty Library shows too.
	it.effect('REQ-493-1: the empty Library offers Import too', () =>
		Effect.gen(function* () {
			const scene = (yield* HtmlScene.make(LibraryNoDeps, {})).shared(PreferencesNoDeps, english);
			scene
				.loaded('comics', [])
				// The side panel keeps the page's --header-height, as the header does (#787).
				.expectMount(HeaderHeight())
				.expect(HtmlLocator.role('button', { name: m.importComic() }))
				.toExist();
		}),
	);
});
