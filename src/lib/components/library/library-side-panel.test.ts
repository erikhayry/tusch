import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Story } from 'effect/ui/testing';
import { ImportComic } from '#lib/features/comics/client/import-comic-file.ts';
import { m } from '#lib/paraglide/messages.js';
import { LibraryMessage } from './library/model';
import { LibraryNoDeps } from './library';
import { HeaderHeight } from '../header/header-height';
import { PreferencesNoDeps } from '../preferences/preferences';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;

const library = () => Story.make(LibraryNoDeps, {}).pipe(Effect.map((s) => s.loaded('comics', [])));
const file = new File(['{}'], 'My comic.json', { type: 'application/json' });

describe("The Library's side panel and ways to start (#787)", () => {
	it.effect('REQ-726-1: each way to start links to the composer on its tab', () =>
		Effect.gen(function* () {
			const scene = (yield* HtmlScene.make(LibraryNoDeps, {})).shared(PreferencesNoDeps, english);
			scene
				.loaded('comics', [])
				// The side panel keeps the page's --header-height, as the header does (#787).
				.expectMount(HeaderHeight())
				.expect(HtmlLocator.role('link', { name: `${m.fullComic()} ${m.fullComicHint()}` }))
				.toHaveAttribute('href', '/new')
				.expect(HtmlLocator.role('link', { name: `${m.quickStrip()} ${m.quickStripCardHint()}` }))
				.toHaveAttribute('href', '/new?mode=strip')
				.expect(HtmlLocator.role('link', { name: `${m.writeMyOwn()} ${m.writeMyOwnCardHint()}` }))
				.toHaveAttribute('href', '/new?mode=written')
				.expect(HtmlLocator.role('link', { name: `${m.kidsComic()} ${m.kidsComicCardHint()}` }))
				.toHaveAttribute('href', '/new?mode=kids');
		}),
	);

	it.effect('REQ-294-1: the side panel links to Settings', () =>
		Effect.gen(function* () {
			const scene = (yield* HtmlScene.make(LibraryNoDeps, {})).shared(PreferencesNoDeps, english);
			scene
				.loaded('comics', [])
				// The side panel keeps the page's --header-height, as the header does (#787).
				.expectMount(HeaderHeight())
				.expect(HtmlLocator.role('link', { name: m.settings() }))
				.toHaveAttribute('href', '/settings');
		}),
	);

	it.effect('REQ-493-1: Import opens the file picker, but not while a file is imported', () =>
		Effect.gen(function* () {
			const s = yield* library();
			s.send(LibraryMessage.ChoseImport())
				.expectExact(HtmlCommand.ShowPicker)
				.resolve(HtmlCommand.ShowPicker, { found: true, opened: true });
			s.send(LibraryMessage.PickedImport({ file }))
				.keepPending(ImportComic)
				.send(LibraryMessage.ChoseImport());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(ImportComic, { comicId: '3f1c9a2e-7b4d-4c5e-9f6a-1b2c3d4e5f60', copy: false })
				.expectExact(Router.Push)
				.resolve(Router.Push, 'navigated');
		}),
	);
});
