import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Locator } from 'effect/ui/testing';
import { ComicStorageError } from '#lib/features/comics/client/comic-persistence.ts';
import { m } from '#lib/paraglide/messages.js';
import { Library } from './library';
import { HeaderHeight } from '../header/header-height';
import { PreferencesNoDeps } from '../preferences/preferences';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;

const heading = HtmlLocator.role('heading', { level: 1 });

describe('Library', () => {
	it.effect('says the library is empty under "Your comics" (REQ-326-1)', () =>
		Effect.gen(function* () {
			const scene = (yield* HtmlScene.make(Library, {})).shared(PreferencesNoDeps, english);
			scene
				.loaded('comics', [])
				// The side panel keeps the page's --header-height, as the header does (#787).
				.expectMount(HeaderHeight())
				.expect(heading)
				.toHaveText(m.yourComics())
				.expect(HtmlLocator.role('paragraph'))
				.toHaveText(m.emptyLibrary());
		}),
	);

	it.effect('says nothing about an empty library while the comics load', () =>
		Effect.gen(function* () {
			const scene = (yield* HtmlScene.make(Library, {})).shared(PreferencesNoDeps, english);
			scene
				.keepPending('comics')
				// The side panel keeps the page's --header-height, as the header does (#787).
				.expectMount(HeaderHeight())
				.expect(heading)
				.toHaveText(m.yourComics())
				.expect(Locator.text(m.emptyLibrary()))
				.toBeAbsent();
		}),
	);

	it.effect('says what to do when the comics cannot be read', () =>
		Effect.gen(function* () {
			const scene = (yield* HtmlScene.make(Library, {})).shared(PreferencesNoDeps, english);
			scene
				.loadFailed('comics', new ComicStorageError({ operation: 'read' }))
				// The side panel keeps the page's --header-height, as the header does (#787).
				.expectMount(HeaderHeight())
				.expect(HtmlLocator.role('alert'))
				.toHaveText(m.comicsUnreadable())
				.expect(Locator.text(m.emptyLibrary()))
				.toBeAbsent();
		}),
	);
});
